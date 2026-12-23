# Polaris by ConScept

Polaris is a design-system builder and canonical reconciliation platform. This repository contains the Phase 1 scaffold and the local login preview.

## Development

Use Node.js 24 or later.

```sh
npm ci
npm run typecheck
npm test
```

The React, TypeScript and Vite versions match the earlier Polaris prototype.

Run `npm run preview` and open [localhost:5173](http://localhost:5173/) for the login preview. Use `?theme=light` or `?theme=dark` to select a theme. The preview uses local simulation. Use `navigator@example.com` and `polaris-preview` for a successful submission. Any other full email and non-empty password trigger the wrong-credentials state.

The Phase 1 sample is available at [localhost:5173/phase-one.json](http://localhost:5173/phase-one.json), including available tokens, eligible region contents and the resolved composition.

## GitHub Pages preview

In the repository settings, go to **Pages → Build and deployment** and choose **GitHub Actions** as the source. The deployment workflow builds and publishes [the Polaris preview](https://andystanescu.github.io/neo-polaris/) on pushes to `main`. You can also run **Deploy Polaris preview to GitHub Pages** from the Actions tab.

To check the Pages build locally, run `npm run build:pages` and then `npx vite preview --mode pages`. Open the preview at `/neo-polaris/`.

The hosted preview uses the same demo sign-in as the local preview. Workspaces and uploaded assets are stored in the current browser for the hosted site. Design file imports and the bundled Polaris Figma snapshot work on Pages. Live Figma link imports require the local preview server.

## Platform version

The login footer displays the platform version as `x.y.z.abcd`.

| Part | Value |
| --- | --- |
| `x` | Major release. Starts at `0` until Polaris is ready to launch. |
| `y` | Number of completed features. Record each completed feature once in `completedFeatures` in `vite.config.mjs`. Foundations → Colours is one feature. |
| `z` | Phase version. Set to `1` throughout Phase 1. |
| `abcd` | Number of Git commits reachable from the checked-out `HEAD`, padded to at least four digits. |

Vite reads the version when a build or preview starts. Restart the preview after committing changes to see the updated count. Use a checkout with full Git history. The npm package version, project schema version and design-system item versions are maintained separately.

## Platform and design-system assets

Polaris has its own interface components, tokens, icons and branding. They are bundled with the app. A workspace’s design system is separate data that Polaris edits, previews, documents, versions and exports for use in other products. Saving or publishing a workspace asset never changes the Polaris interface, its sign-in page or its favicon.

Inside the design system, dependencies can be direct at each level:

- **Foundations feed Components, Patterns, and Layouts.** Each can bind directly to published Foundation values.
- **Components feed Patterns and Layouts.** A layout can reference a component directly.
- **Patterns feed Layouts.** A layout can reference a pattern and include the components it contains.

Compositions reference specific asset versions. Drafts can be previewed in their editors, and consumers can use exported assets without connecting to Polaris.

## Phase 1 structure

| Module | Responsibility |
| --- | --- |
| `src/domain/foundations.ts` | Shared colour, spacing, radius and breakpoint tokens and property bindings. |
| `src/domain/project.ts` | Project records, stable entity and version references, design contracts and token options for each property. |
| `src/domain/composition.ts` | Lists eligible region contents and resolves the same composition tree for preview and export. |
| `src/fixtures/phase-one.ts` | Example records for Button, Call to action and Landing section, with an empty optional action region. |
| `src/export/react-export.ts` | Defines the React export input and output, including the entry file, source and styles, and React peer dependency. |

The platform shell defines the overall page structure. Section contents and authoring choices come from the current project snapshot.

| Section | Authoring data and available choices |
| --- | --- |
| Components | The component record supplies its predefined structure and editable properties. Foundations supply the eligible tokens for each property. |
| Patterns | The pattern record supplies its properties and regions. Foundations supply tokens and responsive breakpoints. Component records supply candidates that meet each region's purpose and eligibility rules. |
| Layouts | The layout record supplies its properties and regions. Foundations supply tokens and responsive breakpoints. Component and pattern records supply eligible candidates. |

The fixture's names, labels, primitive structure and region contents are project data. The resolver reads the records and produces a tree a renderer can consume without an implementation keyed to each library item. A preview will resolve the draft snapshot. A manual export will resolve the snapshot selected by the Navigator. Both use the same eligibility rules, token values and responsive arrangements. Empty optional regions are omitted from the resolved tree. Invalid references, incompatible region contents and missing tokens surface explicit errors.

The Phase 1 fixture is in memory. Separate entity and version IDs preserve explicit dependency relationships as the save, recovery and publication workflows are added. The contracts hold purpose, intended use, behaviour and accessibility requirements for each version. Rendering and React source generation will use the resolved tree. The consuming application supplies its action callback and owns the business logic.

The Phase 1 implementation is complete when supported edits reach component, pattern and layout previews, responsive rules and empty-region handling agree across previews and export, and the generated composition runs in a separate React project.

### Import design files

In Home, choose **Import → Upload a file**. Select JSON tokens, a platform
design inventory, CSS stylesheets, SVGs, or a ZIP containing those files. In
review, choose the ready items you want to import. Polaris remembers referenced
artwork that still needs to be added. SVGs uploaded without an assignment go
to the Icons library.

When a component or Foundation token shares a name with a different item,
compare their attributes in **Duplicate names** and choose which to keep.
Replacing a component adds a saved version to the existing component.

A ZIP can include a `polaris-import.json` file at its root to assign artwork.
Paths are relative to the ZIP root. The logo slots are `full`, `dark`, and
`small`, and optional icon IDs let you keep the same identity across uploads.

```json
{
  "schemaVersion": 1,
  "logos": { "full": "brand/logo.svg", "small": "brand/mark.svg" },
  "icons": [{ "id": "arrow-left", "path": "icons/chevron-left.svg" }]
}
```

CSS import creates an editable component from an individual class rule, with
supported pseudo-classes represented in the editor's state matrix. Named
references can bind to published Foundation tokens. Other supported values
are imported as editable styles. Use the component editor's **Download React**
action to export all variants and sizes with interactive states. Pass the
`variant` and `size` props to choose a combination. CSS cannot supply the original JSX
structure. Review scoped selectors and unsupported declarations in the import
review or under **Unmapped CSS** in the relevant component.

### Import from Figma locally

Set a Figma personal access token in the project root's `.env.local` as
`FIGMA_ACCESS_TOKEN=your-token`, then restart `npm.cmd run preview`.
The token stays on the preview server. Use a token with `file_content:read`
for the files you want to import. The optional `file_variables:read` scope
and Figma Variables API access allow importing variable definitions.

In Home, open **Import → Use a link**, paste a Figma design file or node URL,
and choose **Read Figma link**. The review shows new tokens, component drafts,
and findings before saving to the workspace. Additional variable modes are
imported as separately named tokens. Component drafts retain source links,
variant names, and property definitions for follow-up mapping.
