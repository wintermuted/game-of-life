import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const platform = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier !== 'cloudflare:workers') return nextResolve(specifier, context);
    return {
      shortCircuit: true,
      url: `data:text/javascript,${encodeURIComponent(
        'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }',
      )}`,
    };
  },
});
const { LifeContainer } = await import('./index.js');
platform.deregister();

interface StartOptions {
  image: string;
  instance: string;
  enableInternet: boolean;
  env: Record<string, string>;
}

function gate(): { wait: Promise<void>; release: () => void } {
  let release = (): void => {};
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

function fixture(
  options: { running?: boolean; revision?: string; image?: string; healthy?: () => boolean } = {},
): {
  life: InstanceType<typeof LifeContainer>;
  starts: StartOptions[];
  events: string[];
  requests: Request[];
  writes: [string, string][];
  health: { count: number };
  probing: ReturnType<typeof gate>;
  readiness: ReturnType<typeof gate>;
} {
  const starts: StartOptions[] = [];
  const events: string[] = [];
  const requests: Request[] = [];
  const writes: [string, string][] = [];
  const health = { count: 0 };
  const probing = gate();
  const readiness = gate();
  let running = options.running ?? false;
  let image = options.image ?? 'approved-image';
  const stored = new Map<string, string>();
  if (options.revision) stored.set('configRevision', options.revision);
  const container = {
    images: { life: 'approved-image' },
    get running(): boolean {
      return running;
    },
    async inspect(): Promise<{ image: string }> {
      return { image };
    },
    async destroy(): Promise<void> {
      events.push('destroy');
      running = false;
    },
    start(value: StartOptions): void {
      events.push('start');
      starts.push(value);
      image = value.image;
      running = true;
    },
    async setInactivityTimeout(milliseconds: number): Promise<void> {
      assert.equal(milliseconds, 120000);
    },
    getTcpPort(port: number): { fetch(request: Request): Promise<Response> } {
      assert.equal(port, 3000);
      return {
        async fetch(request): Promise<Response> {
          if (new URL(request.url).pathname === '/health') {
            health.count++;
            if (options.healthy)
              return new Response(null, { status: options.healthy() ? 200 : 503 });
            probing.release();
            await readiness.wait;
            return new Response('ready');
          }
          requests.push(request);
          return new Response('app');
        },
      };
    },
  };
  const state = {
    container,
    storage: {
      async get(key: string): Promise<string | undefined> {
        return stored.get(key);
      },
      async put(key: string, value: string): Promise<void> {
        writes.push([key, value]);
        stored.set(key, value);
      },
    },
    blockConcurrencyWhile(callback: () => Promise<void>): Promise<void> {
      return callback();
    },
  };
  const env = {
    CONFIG_REVISION: 'approved-revision',
    LIFE_CONFIG: {
      GAME_OF_LIFE_ORIGIN: 'https://life.example.test',
      GAME_OF_LIFE_ISSUER: 'https://identity.example.test/api/auth',
      GAME_OF_LIFE_CLIENT_ID: 'enrolled-client',
      PGHOST: 'pooled.example.test',
      PGDATABASE: 'life',
      PGUSER: 'life_runtime',
    },
    GAME_OF_LIFE_CLIENT_SECRET: 'client-fixture',
    GAME_OF_LIFE_STORAGE_SECRET: 's'.repeat(43),
    GAME_OF_LIFE_EDGE_SECRET: 'e'.repeat(43),
    GAME_OF_LIFE_CLEANUP_SECRET: 'c'.repeat(43),
    PGPASSWORD: 'database-fixture',
  };
  // Only the platform base and state are mocked; import and execute the real LifeContainer.
  const life = new LifeContainer(
    state as ConstructorParameters<typeof LifeContainer>[0],
    env as ConstructorParameters<typeof LifeContainer>[1],
  );
  return { life, starts, events, requests, writes, health, probing, readiness };
}

test('running containers are replaced for either configuration revision or image changes', async (): Promise<void> => {
  for (const previous of [
    { running: true, revision: 'previous-revision', image: 'approved-image' },
    { running: true, revision: 'approved-revision', image: 'previous-image' },
  ]) {
    const state = fixture(previous);
    state.readiness.release();
    assert.equal(
      (await state.life.fetch(new Request('https://life.example.test/play'))).status,
      200,
    );
    assert.deepStrictEqual(state.events, ['destroy', 'start']);
    assert.equal(state.starts.length, 1);
    assert.equal(state.starts[0].image, 'approved-image');
    assert.equal(state.starts[0].env.PGPASSWORD, 'database-fixture');
    assert.equal(state.starts[0].env.GAME_OF_LIFE_RUNTIME, 'hosted');
    assert.deepStrictEqual(state.writes, [['configRevision', 'approved-revision']]);
    assert.equal(state.health.count, 1);
  }
});

test('unchanged warm containers are reused without restarting or replaying requests', async (): Promise<void> => {
  const state = fixture({ running: true, revision: 'approved-revision' });
  state.readiness.release();
  for (let i = 0; i < 2; i++) {
    const response = await state.life.fetch(
      new Request('https://life.example.test/api/boards', {
        method: 'POST',
        body: `board-${i}`,
      }),
    );
    assert.equal(response.status, 200);
  }
  assert.deepStrictEqual(state.events, []);
  assert.deepStrictEqual(state.starts, []);
  assert.deepStrictEqual(state.writes, []);
  assert.equal(state.health.count, 1);
  assert.equal(state.requests.length, 2);
  assert.deepStrictEqual(await Promise.all(state.requests.map((request) => request.text())), [
    'board-0',
    'board-1',
  ]);
});

test('concurrent cold requests share one start and wait for readiness before forwarding', async (): Promise<void> => {
  const state = fixture();
  const first = state.life.fetch(new Request('https://life.example.test/play'));
  const second = state.life.fetch(new Request('https://life.example.test/account'));
  await state.probing.wait;
  assert.equal(state.starts.length, 1);
  assert.equal(state.requests.length, 0);
  assert.equal(state.starts[0].instance, 'basic');
  assert.equal(state.starts[0].enableInternet, true);
  state.readiness.release();
  assert.deepStrictEqual(
    (await Promise.all([first, second])).map((response) => response.status),
    [200, 200],
  );
  assert.deepStrictEqual(state.events, ['start']);
  assert.equal(state.health.count, 1);
  assert.deepStrictEqual(state.writes, [['configRevision', 'approved-revision']]);
  assert.equal(state.requests.length, 2);
  for (const request of state.requests) {
    assert.equal(request.headers.get('x-forwarded-host'), 'life.example.test');
    assert.equal(request.headers.get('x-forwarded-proto'), 'https');
    assert.equal(request.headers.get('x-life-ingress'), 'e'.repeat(43));
  }
});

test('cold starts that take longer than 30 seconds still forward once ready', async (): Promise<void> => {
  const realNow = Date.now;
  let now = realNow();
  const started = now;
  Date.now = (): number => now;
  Object.defineProperty(globalThis, 'scheduler', {
    configurable: true,
    value: {
      async wait(milliseconds: number): Promise<void> {
        now += milliseconds;
      },
    },
  });
  try {
    const state = fixture({ healthy: () => now - started >= 60000 });
    const response = await state.life.fetch(new Request('https://life.example.test/play'));
    assert.equal(response.status, 200);
    assert.equal(state.requests.length, 1);
    assert.ok(state.health.count > 1);
  } finally {
    Date.now = realNow;
    Reflect.deleteProperty(globalThis, 'scheduler');
  }
});
