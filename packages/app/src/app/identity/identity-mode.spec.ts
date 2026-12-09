import { afterEach, expect, test, vi } from 'vitest';

afterEach((): void => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

test('only the explicit root-hosted production target enables hosted identity', async (): Promise<void> => {
  vi.stubEnv('DEV', false);
  vi.stubEnv('PROD', true);
  vi.stubEnv('MODE', 'hosted-development');
  vi.stubEnv('BASE_URL', '/');
  vi.stubEnv('VITE_HOSTED_IDENTITY', '1');
  vi.stubEnv('VITE_LOCAL_IDENTITY', undefined);
  expect((await import('./session')).identityEnabled).toBe(true);
});

test.each([
  ['production', '/game-of-life/', undefined, undefined],
  ['storybook', '/storybook/', undefined, undefined],
  ['production', '/', '1', undefined],
  ['storybook', '/', '1', undefined],
  ['hosted-development', '/game-of-life/', '1', undefined],
  ['hosted-development', '/', undefined, undefined],
  ['hosted-development', '/', '1', '1'],
])(
  'static or mixed targets stay disabled: %s %s %s %s',
  async (mode, base, hosted, local): Promise<void> => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('PROD', true);
    vi.stubEnv('MODE', mode);
    vi.stubEnv('BASE_URL', base);
    vi.stubEnv('VITE_HOSTED_IDENTITY', hosted);
    vi.stubEnv('VITE_LOCAL_IDENTITY', local);
    expect((await import('./session')).identityEnabled).toBe(false);
  },
);
