import { useEffect, useRef, useState } from 'react';
import type { Message } from '../../../i18n/message';

/** The playground's toast state and the function to show a message. */
export interface BoardNotifications {
  /**
   * Shows a message in the toast, which hides itself after 3 seconds. The message is translated
   * when shown, so it follows a language switch.
   */
  notify: (message: Message) => void;
  /** Whether the toast is showing. */
  snackbarOpen: boolean;
  /** The message in the toast, or `null` before the first one. */
  snackbarMessage: Message | null;
  /** Called when the user dismisses the toast. */
  handleSnackbarClose: () => void;
}

/** Returns the playground's toast state and a function to show messages. */
export function useBoardNotifications(): BoardNotifications {
  const [snackbarOpen, setSnackbarOpen] = useState(false);

  const [snackbarMessage, setSnackbarMessage] = useState<Message | null>(null);

  const toastHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleSnackbarClose(): void {
    setSnackbarOpen(false);
    if (toastHideTimer.current) clearTimeout(toastHideTimer.current);
  }

  useEffect(() => {
    if (snackbarOpen) {
      if (toastHideTimer.current) clearTimeout(toastHideTimer.current);
      toastHideTimer.current = setTimeout(() => setSnackbarOpen(false), 3000);
    }
    return () => {
      if (toastHideTimer.current) clearTimeout(toastHideTimer.current);
    };
  }, [snackbarOpen, snackbarMessage]);
  function notify(message: Message): void {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  }

  return { notify, snackbarOpen, snackbarMessage, handleSnackbarClose };
}
