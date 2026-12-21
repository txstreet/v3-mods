# TxStreet V3 · mods

Describe what you want in [Mods → Create](https://txstreet-beta.pages.dev/mods?tab=create) and give the prompt to your coding agent. The agent selects the hooks, services and files needed for a single TypeScript extension.

Paste the whole response in **Agent reply**. For a self-contained scene layer, **Review extension** runs sample frames in an isolated interpreter. Check the source and choose **Confirm & enable**. Manage saved extensions under **Installed**. Other hooks, external imports and custom interfaces require a reviewed frontend build.

## Build and test

Work in [v3-frontend](https://github.com/txstreet/v3-frontend). Read the [creator guide](AGENTS.md), [SDK](https://github.com/txstreet/v3-frontend/blob/main/src/mods/sdk.ts) and relevant host code. This repository includes a snapshot of the SDK and examples. The frontend builds and runs extensions.

Review changes before starting the app. Run `npm test` and `npm run build` in the frontend, then try the mod under **Mods → Discover** using `npm run dev`. Test disabling it and switching streets.

## Share an extension

Submit a pull request with the extension folder, tests, credits and a preview. Describe any dependencies, external services and compatibility concerns. Code runs with the app's permissions and needs review before inclusion in a build.

For existing data-only catalogs, `node check.mjs` validates `txstreet.json` and the featured list. **Add repo** reads catalog data only.
