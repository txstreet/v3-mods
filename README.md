# TxStreet V3 · mods

Open [Mods → Create](https://txstreet-beta.pages.dev/mods?tab=create), describe your idea and give the prompt to your agent. The prompt includes the [working TypeScript template](AGENTS.md#give-this-to-your-ai-agent). The agent can use it without repository access.

Paste the reply into **Agent reply**, choose **Review extension**, then **Confirm & enable**. The browser runs a single `defineMod` module with `hooks.layer` in an isolated interpreter. Older literal replies convert to TypeScript at review. New replies should always use TypeScript. Manage saved extensions under **Installed** or use `?mods=off` for safe mode.

The [browser contract](AGENTS.md#browser-installation) is revision 2. The manifest stays at `api: 1`. Other hooks, external imports and custom interfaces require a reviewed frontend build. **Add repo** is for data catalogs only.

## Build and test

Work in [v3-frontend](https://github.com/txstreet/v3-frontend). Read the [creator guide](AGENTS.md), [SDK](https://github.com/txstreet/v3-frontend/blob/main/src/mods/sdk.ts) and relevant host code. This repository includes a snapshot of the SDK and examples. The frontend builds and runs extensions.

Review changes before starting the app. Run `npm test` and `npm run build` in the frontend, then try the mod under **Mods → Discover** using `npm run dev`. Test disabling it and switching streets.

## Share an extension

Submit a pull request with the extension folder, tests, credits and a preview. Describe any dependencies, external services and compatibility concerns. Bundled code runs with the app's permissions and needs review before inclusion in a build.

For existing data-only catalogs, `node check.mjs` validates `txstreet.json` and the featured list. **Add repo** reads catalog data only.
