# TxStreet V3 · mods

Try a timed animation in [Mods → Create](https://txstreet-beta.pages.dev/mods?tab=create). Paste the final `street(...)` block from chat and review the effect before enabling it. See the [guide and examples](AGENTS.md#give-this-to-your-ai-agent).

To try the catalog in this repository, open **Mods → Add repo**, enter `txstreet/v3-mods` and choose **Load repo**. Shop Fireworks is the working example. Installed copies stay pinned until you review an update.

## Share an effect

1. Use **Installed → Details & source → Export repo**. Save the resulting `txstreet.json` in the root of your public repository. Set your author credit and version.
2. To submit here, clone this repository. Using Node 22+, run `node check.mjs ./submission.json --dry-run` with the exported file, then repeat without `--dry-run` and run `node check.mjs`.
3. Open a pull request with a preview, credits and test results. Use a new id for a remix.

## Build a full extension

Use the [frontend checkout](https://github.com/txstreet/v3-frontend) for TypeScript. Read the [SDK](https://github.com/txstreet/v3-frontend/blob/main/src/mods/sdk.ts) and [Destruction Mode](https://github.com/txstreet/v3-frontend/tree/main/extensions/destruction). This repository carries a snapshot of the validator, guide, SDK and examples. Full extensions need a reviewed frontend build. Never run arbitrary code pasted from chat.
