import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// The canvas-server specs run in node, where there is no document to keep in step.
if (typeof document !== 'undefined') await import('./i18n/config');

if (
  typeof HTMLCanvasElement !== 'undefined' &&
  !vi.isMockFunction(HTMLCanvasElement.prototype.getContext)
) {
  const context = {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    putImageData: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
  };
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: vi.fn(() => context),
  });
}

if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
}
