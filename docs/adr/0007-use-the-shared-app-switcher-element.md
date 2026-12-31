# 0007: Use the shared app switcher element

- Status: Proposed
- Date: 2026-12-30
- Supersedes: None
- Superseded by: None
- Status note: The draft uses a local tarball for development; switch to the published package before merging.

## Context

Each jnyeholt.io app should link to the others from its footer, and a new app
should appear without releasing every other app. jnyeholt.io publishes the live
apps at `https://jnyeholt.io/apps.json`. wintermuted-ui provides the menu as
`@wintermuted/ui-app-switcher`, a custom element with a built-in copy of that
list. The package isn't published yet.

## Decision

The footer uses `<wm-app-switcher>` from the shared package, through the app's
`AppSwitcher` adapter. When the reader first uses it, the element requests the
current list from jnyeholt.io without credentials or a referrer, and keeps its
built-in list if that fails. It accepts only https addresses on jnyeholt.io. The
identity server's pages allow `https://jnyeholt.io` in `connect-src`.

## Alternatives considered

- A picker of our own: each app would repeat the list validation, keyboard
  handling and styling.
- A list built into the app: a new app would need a release of every app.

## Consequences

- The app gains a runtime dependency on a response from another origin.
  jnyeholt.io can change which links the footer shows, within its own domain.
- The package must be published before the app can install it without the
  uncommitted development tarball.
- The element renders in a shadow root, so the app's lint rules and styles
  don't reach inside it.
