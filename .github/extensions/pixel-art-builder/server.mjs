import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { realpath } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { acquireWorktreeLock } from './worktree-lock.mjs';

// stdout carries the JSON-lines protocol to provider.mjs; everything else goes to stderr.
const protocolWrite = process.stdout.write.bind(process.stdout);
const send = (message) => protocolWrite(`${JSON.stringify(message)}\n`);
process.stdout.write = process.stderr.write.bind(process.stderr);

const root = process.env.PIXEL_ART_ROOT;
const appDirectory = join(root, 'packages', 'pixel-art-app');
let server;
let service;
let lock;
let closing = false;

async function shutdown() {
  if (closing) return;
  closing = true;
  server?.httpServer?.closeAllConnections();
  await server?.close();
  if (lock) await lock();
}

process.stdin.once('end', () => {
  void shutdown().then(
    () => process.exit(0),
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
});
process.stdout.once('error', (error) => {
  console.error(`Canvas provider transport closed: ${error.message}`);
  void shutdown().then(
    () => process.exit(1),
    () => process.exit(1),
  );
});

try {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12))
    throw new Error('Pixel Art Builder requires Node.js 22.12 or later.');
  lock = await acquireWorktreeLock(root);
  const require = createRequire(join(await realpath(appDirectory), 'package.json'));
  const vite = await import(pathToFileURL(require.resolve('vite')).href);
  // Loads the TypeScript backend (shared domain validator included) through Vite itself.
  const { module: backend } = await vite.runnerImport(
    join(appDirectory, 'canvas-server', 'plugin.ts'),
  );
  const plugin = backend.pixelArtCanvasPlugin(root);
  server = await vite.createServer({
    configFile: join(appDirectory, 'vite.config.ts'),
    cacheDir: join(root, 'node_modules', '.vite-pixel-art-canvas'),
    mode: backend.CANVAS_MODE,
    plugins: [plugin],
    // No SPA fallback: unknown paths 404 instead of serving the browser-store app.
    appType: 'mpa',
    clearScreen: false,
    server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false, open: false },
  });
  await server.listen();
  service = plugin.api.canvas;
  service.origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  createInterface({ input: process.stdin }).on('line', async (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const { id, method, input } = message;
    try {
      const result = await service.invoke(method, input);
      send({ id, result, instances: service.panels.size });
    } catch (error) {
      send({
        id,
        error: { code: error.code || 'pixel_art_error', message: error.message },
        instances: service.panels.size,
      });
    }
  });
  send({ ready: true });
} catch (error) {
  console.error(
    `Canvas startup failed: ${error.message}. Run npm install if dependencies are missing.`,
  );
  await shutdown();
  process.exit(1);
}
