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

### Temporary testing

Temporary add-ons are removed when Firefox quits. Options:

- Manual: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `dist/firefox/manifest.json`.
- Auto-reloading dev loop (`web-ext`): run `npm run watch` in one terminal and `npm run firefox:dev` in another. `web-ext run` watches `dist/firefox` and reloads the add-on after each rebuild. If Firefox is not auto-detected, pass `-- --firefox "C:\Program Files\Mozilla Firefox\firefox.exe"`. It uses a fresh temporary profile by default (not logged into YouTube); to reuse your normal profile pass `--firefox-profile` (fully quit Firefox first, since the profile is locked):
  ```sh
  npm run firefox:dev -- --firefox-profile "C:\Users\<you>\AppData\Roaming\Mozilla\Firefox\Profiles\<profile>"
  ```
- Via the Firefox MCP (`firefox-project` in `.mcp.json`): start Firefox with both automation flags first, then the agent can install `dist/firefox` as a temporary add-on. Firefox only accepts one automation client at a time.
  ```sh
  & "C:\Program Files\Mozilla Firefox\firefox.exe" --marionette --remote-debugging-port 9222
  ```

### Signing / permanent install

Release Firefox only installs AMO-signed builds. Get AMO API keys from https://addons.mozilla.org/developers/addon/api/key/, copy `.env.example` to `.env`, and fill in `WEB_EXT_API_KEY` (AMO's **JWT issuer**) and `WEB_EXT_API_SECRET` (AMO's **JWT secret**). `.env` is gitignored, and `scripts/sign.mjs` loads it without printing the values.

Bump the version in both manifests first (AMO rejects duplicate versions), then run:

```sh
npm run firefox:sign
```

This builds, signs on the `unlisted` channel (self-distributed; automated signing, no public listing), and writes the signed `.xpi` to `dist/`. Install it once from `about:addons` -> gear -> **Install Add-on From File**.

To update the public AMO listing instead (goes through AMO review):

```sh
npm run firefox:sign -- --channel listed
```

This submits the version and exits without waiting for review; track the review and download the signed `.xpi` from the AMO Developer Hub once approved.

You can also upload `dist/yt-speed-button-firefox-<version>.zip` manually on AMO. The add-on ID `yt-speed-button-firefox@AIME` is unchanged, so it updates the existing listing.

## Versioning

Both manifests must keep the same `manifest_version`, `name`, `version`, `description`, and `content_scripts`; the build fails if they drift. Bump the version in both files together.

- The version must be higher than the last Firefox release (`2.881069.2`). The shared version is now `3.0.0`.
- Chrome requires 1-4 dot-separated integers, each 0-65535, with no leading zeros. The build checks this too.
