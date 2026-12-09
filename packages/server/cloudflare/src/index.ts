import { DurableObject } from 'cloudflare:workers';
import { containerEnvironment, forwardRequest, type RuntimeEnv } from './config.js';
import { workerFetch, unavailable } from './worker.js';

interface Env extends RuntimeEnv {
  LIFE: DurableObjectNamespace<LifeContainer>;
}
const idleMs = 120000;

export class LifeContainer extends DurableObject<Env> {
  private starting?: Promise<void>;
  private ready = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    if (ctx.container?.running) {
      void ctx.blockConcurrencyWhile(() => ctx.container!.setInactivityTimeout(idleMs));
    }
  }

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
    const deadline = Date.now() + 30000;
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

export default {
  fetch: workerFetch,
} satisfies ExportedHandler<Env>;
