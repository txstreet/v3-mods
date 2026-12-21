# TxStreet mods

[Create a mod](https://txstreet-beta.pages.dev/mods?tab=create) with a coding agent. Describe your idea, paste the TypeScript reply, review it and enable it. See the [browser API](AGENTS.md#browser-installation) and [example](examples/block-marker/index.ts).

**Only enable code you trust.** Review reads declarations in isolation. After confirmation, a mod runs with page access and can change displayed data, read site storage and contact external services. Use [safe mode](https://txstreet-beta.pages.dev/mods?mods=off) to disable a problem mod.

## Share your mod

Download `index.ts` from **Installed → Details & source**. Put it at the root of your GitHub repository. Anyone can open it with **Add repo** using the repository name, a tag or a direct .ts URL. Review and enable each version separately.

## Submit an extension

Add `extensions/<id>/index.ts` with its tests, credits and preview. Describe dependencies, permissions and compatibility. Run `node check.mjs` to check folder layout and featured IDs. Test the extension in [v3-frontend](https://github.com/txstreet/v3-frontend) with `npm test` and `npm run build`. Bundled extensions run with app permissions and require code review.
