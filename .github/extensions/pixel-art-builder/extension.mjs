import { CanvasError, createCanvas, joinSession } from '@microsoft/copilot-sdk/extension';
import manifest from './extension.json' with { type: 'json' };
import { CanvasProvider } from './provider.mjs';

const [declaration] = manifest.canvases;
const provider = new CanvasProvider(new URL('../../../', import.meta.url));

const invoke = async (method, input) => {
  try {
    return await provider.request(method, input);
  } catch (error) {
    throw new CanvasError(error.code || 'pixel_art_error', error.message);
  }
};

await joinSession({
  canvases: {
    definitions: [
      createCanvas({
        ...declaration,
        actions: declaration.actions.map((action) => ({
          ...action,
          handler: (ctx) => invoke(action.name, ctx.input ?? {}),
        })),
        // Also runs with reason "rehydrate" after reloads; the panel token is reused
        // while the server lives and reissued if it restarted.
        open: async (ctx) => {
          const result = await invoke('open', { instanceId: ctx.instanceId, ...(ctx.input ?? {}) });
          return { title: 'Pixel Art Builder', url: result.url };
        },
        onClose: async (ctx) => {
          await invoke('close', { instanceId: ctx.instanceId });
        },
      }),
    ],
  },
});
