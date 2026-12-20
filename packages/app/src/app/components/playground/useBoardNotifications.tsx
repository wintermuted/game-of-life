import { useEffect, useRef, useState } from 'react';

/** The playground's toast state and the function to show a message. */
export interface BoardNotifications {
  /** Shows a message in the toast, which hides itself after 3 seconds. */
  notify: (message: string) => void;
  /** Whether the toast is showing. */
  snackbarOpen: boolean;
  /** The message in the toast. */
  snackbarMessage: string;
  /** Called when the user dismisses the toast. */
  handleSnackbarClose: () => void;
}

/** Returns the playground's toast state and a function to show messages. */
export function useBoardNotifications(): BoardNotifications {
  const [snackbarOpen, setSnackbarOpen] = useState(false);

  const [snackbarMessage, setSnackbarMessage] = useState('');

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
  function notify(message: string): void {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  }

  return { notify, snackbarOpen, snackbarMessage, handleSnackbarClose };
}
