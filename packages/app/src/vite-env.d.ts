/// <reference types="vite/client" />

/** The build settings that vite.config.mts passes to the app. */
interface ImportMetaEnv {
  /** The app's new address, in the old address's last build only. Otherwise `''`. */
  readonly MOVED_TO: string;
  /** The last day the old address serves the app, as `YYYY-MM-DD`, or `''` with no `MOVED_TO`. */
  readonly MOVED_UNTIL: string;
}
