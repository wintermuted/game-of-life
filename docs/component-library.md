# Product component library

[Back to README](../README.md) | [Published catalog](https://wintermuted.github.io/game-of-life/storybook/)

Run `npm run storybook` to maintain and inspect reusable product UI independently
of the game. Stories cover segmented controls, tabs, palettes, pattern previews,
the canvas grid, rules, playback/edit controls, drawing colors, stamps, the minimap,
pattern cards, source/metadata badges, pattern information, and simulation metrics.

Variants include empty, disabled, locked, editable, speed/zoom limits, invalid color
drafts, experimental births, and dark themes. The toolbar switches light/dark
themes and English/Spanish. Dedicated per-language i18next instances use app
resources, allowing translated variants on the same Docs page without changing
other stories. There is no browser language detection or persisted preference.

## Authoring stories

Stories live in `packages/storybook/src/*.stories.tsx`. Import components from
their owning `@game-of-life/ui*` public entry points and real engine fixtures
from `@game-of-life/core`. Keep production components in existing libraries;
Storybook is a host, not another implementation or UI umbrella.

Add typed `Meta` with `satisfies Meta<typeof Component>` and `StoryObj<typeof meta>`,
provide representative args, and describe meaningful states. Controlled components
wrap their render function in `withLiveArgs` (`src/withLiveArgs.tsx`) so interactions
update Controls and also re-render when Vitest runs the story, where Storybook's
`useArgs` has no effect. Global `autodocs` creates API docs; `play` functions
demonstrate interaction assertions using `storybook/test`.

`npx nx run @game-of-life/storybook:a11y` renders every story in headless Chromium
through `@storybook/addon-vitest`. A render error, a failing `play` function or,
because the preview sets `a11y.test: 'error'`, any axe violation fails the run.
CI runs it in the Accessibility job; see [Accessibility](accessibility.md).

The Accessibility panel shows the same automated checks for the selected story.
Treat results as evidence, not a replacement for keyboard/screen-reader checks,
especially for canvas components. Product layout CSS remains app-owned and is
loaded, not copied, by the preview.

## Extracted components

The ten additional components are exported by their owning packages:

| Package                     | Components                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `@game-of-life/ui-controls` | `PlaybackControls`, `EditToolControls`, `DrawColorPicker`, `StampPicker`, `SimulationMetrics` |
| `@game-of-life/ui-grid`     | `GridMinimap`, with `GridMinimapProps` and `ViewportMetrics`                                  |
| `@game-of-life/ui-patterns` | `PatternCard`, `PatternSourceBadge`, `PatternMetadataBadges`, `PatternInfoPanel`              |

The next ten extractions are cataloged by responsibility, not as interchangeable
primitives:

| Storybook section                 | Components                                                                                   | Owning package |
| --------------------------------- | -------------------------------------------------------------------------------------------- | -------------- |
| Product / Forms                   | `BoardNameForm`, `BoardDetailsForm`                                                          | `ui-patterns`  |
| Product / Compositions / Patterns | `PatternCatalogToolbar`, `PatternGallerySection`, `CatalogEmptyState`, `BoardPopularityList` | `ui-patterns`  |
| Product / Compositions / Controls | `BoardHeader`, `CellDataInspector`, `SimulationSettingsPanel`                                | `ui-controls`  |
| Product / Primitives              | `DisclosureSection`                                                                          | `ui`           |

Forms include fields and submit/cancel actions; the host retains modal
infrastructure, titles, save/edit mode, and persistence. Product compositions
combine existing controls through explicit controlled props, not app hook objects.
They do not replace upstream generic primitives. Gallery/disclosure shells serve
existing Explore/Profile and diagnostics/info-panel uses. Other marked duplicates
remain deferred.

Routing, clipboard operations, copy-feedback timing, date formatting, popover
positioning, URL state, and simulation state remain app-owned. All hosts continue
loading existing theme/product styles. These extractions added 42 examples,
bringing the catalog to 26 component groups and 99 stories.

Each component has public props and independent examples. Drawing colors/edit
tools receive controlled values/callbacks rather than hook results. Stamp selection
owns menu geometry and key feedback; host-controlled search/category values can
survive mode changes.

App owns route links, recent-board tracking, favorites/forks, diagnostic
calculations, and information-panel persistence. Hosts render pattern links via
`renderLink`; standalone stories use anchors. Simulation metrics take core
statistics and a presentation-only diagnostics shape, not app hook types.

## Deferred duplicates

Search source for `DEDUPLICATE-LATER` or read component Storybook descriptions:

| Extracted component     | Remaining overlap                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `PatternCard`           | Card view in `packages/app/src/app/components/ProfileBoardSection.tsx`                                                                      |
| `PatternSourceBadge`    | Profile card/table source badges in `ProfileBoardSection.tsx`                                                                               |
| `PatternMetadataBadges` | Category/ruleset/tag cells in `packages/app/src/app/components/explore/ExplorePatternTable.tsx`                                             |
| `BoardPopularityList`   | Compact fork list in `packages/app/src/app/components/playground/PlaygroundPatternInfo.tsx`; full and compact presentations remain distinct |

Remaining card/badge and compact-fork presentations are unchanged apart from
markers. Explore adapters consume extracted components without combining profile
or table behavior. `DrawColorPicker` and `SimulationMetrics` compose canonical
Wintermuted primitives rather than copying upstream implementations.

## Build and publishing

`npm run build:storybook` produces `packages/storybook/build` for any static host.
The `npm run build` CI gate includes the catalog and its TypeScript configuration
on Node 22 and 24; Node 24 uploads a `product-component-library` artifact.

Pages publishes the catalog alongside the demo. PR catalogs live in the demo
preview's `storybook/` subdirectory. Relative asset URLs support both locations
without separate build configuration. Development resolves workspace libraries
from source without prebuilding them. See [Deployment](deployment.md).
