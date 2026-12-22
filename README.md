# YouTube quick speed slider

Adds a 1.00x-3.00x playback speed slider to the YouTube control bar. The extension logic lives in one shared `content.js`; each browser gets its own manifest, built with plain Node.js and no dependencies.

## Repository layout

- `content.js` - shared extension logic used by both browsers
- `manifests/chrome.json` - Chrome manifest (`version_name`, no add-on ID)
- `manifests/firefox.json` - Firefox manifest (`browser_specific_settings.gecko`, keeps the existing AMO add-on ID)
- `scripts/build.mjs` - validates the manifests, outputs unpacked folders and release zips
- `archive/firefox` branch - frozen original Firefox-only implementation extracted from `yt-speed-button-firefox.zip` (including the unused prototype scripts). Not maintained.

## Build

Requires Node.js 18 or newer. There is nothing to install.

```sh
npm run build
```

This writes:

- `dist/chrome/` - unpacked Chrome extension
- `dist/firefox/` - unpacked Firefox extension
- `dist/yt-speed-button-chrome-<version>.zip`
- `dist/yt-speed-button-firefox-<version>.zip`

`npm run watch` rebuilds whenever `content.js` or a manifest changes.

## Load in Chrome

Chrome is loaded unpacked, not from the Web Store.

1. Run `npm run build`.
2. Open `chrome://extensions` and enable Developer mode.
3. Click **Load unpacked** and select `dist/chrome` (not the repository root).
4. After changing source or rebuilding, click the reload button on the extension card.

The **Pack extension** option is separate from local loading: Chrome signs a `.crx` with a key and writes the `.crx` and a private `.pem` key next to the selected folder (by default in its parent directory). It is not needed for unpacked use; keep any `.pem` file private.

## Load / publish in Firefox

Temporary testing: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `dist/firefox/manifest.json`.

For AMO, upload `dist/yt-speed-button-firefox-<version>.zip`. The add-on ID `yt-speed-button-firefox@AIME` is unchanged, so it updates the existing listing.

## Versioning

Both manifests must keep the same `manifest_version`, `name`, `version`, `description`, and `content_scripts`; the build fails if they drift. Bump the version in both files together.

- The version must be higher than the last Firefox release (`2.881069.2`). The shared version is now `3.0.0`.
- Chrome requires 1-4 dot-separated integers, each 0-65535, with no leading zeros. The build checks this too.
