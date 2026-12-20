import { DurableObject } from 'cloudflare:workers';
import { containerEnvironment, forwardRequest, type RuntimeEnv } from './config.js';
import { workerFetch, unavailable } from './worker.js';

/** The bindings of the Durable Object that runs the app container. */
interface Env extends RuntimeEnv {
  /** The namespace of {@link LifeContainer} Durable Objects. */
  LIFE: DurableObjectNamespace<LifeContainer>;
}
const idleMs = 120000;
/**
 * The time, in milliseconds, that a request waits for a starting container to report ready.
 *
 * Cold starts, including the first start after a deploy, take more than 30 seconds. This stays
 * below the 2-minute request timeout of the hosted readiness check.
 */
const readinessMs = 90000;

/**
 * A Durable Object that runs the app container, starts or restarts it with the current
 * configuration, and forwards requests to it on port 3000.
 *
 * A request that starts the container waits up to 90 seconds for it to become ready. The
 * container stops after 2 minutes without activity.
 */
export class LifeContainer extends DurableObject<Env> {
  private starting?: Promise<void>;
  private ready = false;

  /**
   * Creates the Durable Object, renewing the inactivity timeout of an already running
   * container.
   */
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    if (ctx.container?.running) {
      void ctx.blockConcurrencyWhile(() => ctx.container!.setInactivityTimeout(idleMs));
    }
  }

  /**
   * Forwards a request to the container, starting it and waiting for readiness first if needed.
   *
   * @returns The container's response, or a `503` response if the configuration is invalid or
   * the container can't be reached.
   */
  async fetch(request: Request): Promise<Response> {
    try {
      const values = containerEnvironment(this.env);
      if (!this.ready || !this.ctx.container?.running) {
        this.starting ??= this.startAndWait(values).finally((): void => {
          this.starting = undefined;
        });
        await this.starting;
      }
      return await this.ctx
        .container!.getTcpPort(3000)
        .fetch(
          forwardRequest(request, values.GAME_OF_LIFE_ORIGIN, this.env.GAME_OF_LIFE_EDGE_SECRET),
        );
    } catch {
      console.error('Game of Life ingress unavailable; credential details omitted.');
      return unavailable();
    }
  }

  private async startAndWait(values: Record<string, string>): Promise<void> {
    this.ready = false;
    const container = this.ctx.container;
    if (!container) throw new Error('Game of Life container binding missing.');
    const revision = await this.ctx.storage.get<string>('configRevision');
    const current = container.running ? await container.inspect() : null;
    if (
      container.running &&
      (current?.image !== container.images.life || revision !== this.env.CONFIG_REVISION)
    )
      await container.destroy();
    if (!container.running) {
      container.start({
        image: container.images.life,
        instance: 'basic',
        enableInternet: true,
        env: values,
      });
      await this.ctx.storage.put('configRevision', this.env.CONFIG_REVISION);
    }
    await container.setInactivityTimeout(idleMs);
    const deadline = Date.now() + readinessMs;
    while (Date.now() < deadline) {
      try {
        const probe = forwardRequest(
          new Request(values.GAME_OF_LIFE_ORIGIN + '/health'),
          values.GAME_OF_LIFE_ORIGIN,
          this.env.GAME_OF_LIFE_EDGE_SECRET,
        );
        const response = await container
          .getTcpPort(3000)
          .fetch(new Request(probe, { signal: AbortSignal.timeout(1000) }));
        await response.body?.cancel();
        if (response.ok) {
          this.ready = true;
          return;
        }
      } catch {
        // Only readiness probes are retried; authentication and board mutations are never replayed.
      }
      await scheduler.wait(250);
    }
    throw new Error('Game of Life database/UI readiness timed out.');
  }
}

/** The Worker entry point, which routes public requests to the {@link LifeContainer}. */
export default {
  fetch: workerFetch,
} satisfies ExportedHandler<Env>;
