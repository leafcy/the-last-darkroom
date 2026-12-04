# The Last Darkroom

A browser horror puzzle made for Kiroween 2026. Develop, dodge and re-crop old photographs to find who was cut out of the picture.

Enter the darkroom from the title screen. Click, hold and drag objects to work. Press **H** for a hint, **M** to mute, **F** to flip a print and **Enter** to pin or inspect when prompted. English and Simplified Chinese are available in the title screen and in the room. The game requires WebGL.

## Run from source

Install Node.js 24.x, which includes npm. Open a terminal in the extracted `the-last-darkroom` directory where `package.json` is located.

```sh
npm ci
npm run dev
```

Open the URL Vite prints, usually `http://localhost:5173/the-last-darkroom/`.

To build and preview the production version:

```sh
npm run build
npx vite preview --host 127.0.0.1
```

Open the URL the preview prints, usually `http://127.0.0.1:4173/the-last-darkroom/`.

`npm test` runs the automated tests. Run `npm run assets:check -- --strict` after changing assets to validate them and refresh the preload manifest. To run the full local verification suite, first install Playwright Chromium with `npx playwright install chromium`, then run `npm run verify`.

## Deploy the static game

**GitHub Pages project site.** Put the contents of the source directory at the root of a repository named `the-last-darkroom`, including the hidden `.kiro` and `.github` directories. On GitHub, select **GitHub Actions** in **Settings → Pages → Build and deployment → Source**. In **Actions**, run **Deploy to GitHub Pages** on the branch containing the source. The workflow builds with Node.js 24 and publishes `dist/` as the Pages artifact. Open the deployment URL GitHub displays. The expected URL for a standard project site is `https://<account>.github.io/the-last-darkroom/`.

**Other static hosts.** Extract the companion `-static.zip` into the document root at `https://<host>/`. It contains a root landing page and the complete game in `the-last-darkroom/`. Visit `https://<host>/the-last-darkroom/`, or open the host root to follow the redirect. To deploy a fresh build from source in the same layout, put the contents of `dist/` in a directory called `the-last-darkroom/` directly under the host's document root. The build and its generated preload URLs use this fixed path.

To try the extracted static ZIP locally, run the following command from the directory containing the outer `index.html`. The larger connection queue handles the game's parallel asset requests.

```sh
python3 -c 'from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer; ThreadingHTTPServer.request_queue_size = 128; ThreadingHTTPServer(("127.0.0.1", 8080), SimpleHTTPRequestHandler).serve_forever()'
```

Visit `http://127.0.0.1:8080/`.

## Kiro and asset credits

The [Kiro steering files](.kiro/steering) provide project and data conventions. The [darkroom spec](.kiro/specs/darkroom-core) contains the requirements, design and task history. The [hook definitions](.kiro/hooks) cover puzzle-data validation, asset-manifest maintenance and post-task verification. Some historical spec entries cite local screenshot runs from development.

Station props were modelled and rendered in Blender. See the [asset credits](public/assets/CREDITS.md), [art intake log](docs/ASSETS.md) and [recorded art prompts and processing](docs/provenance/task-2-7). The art log records local candidate clearance and pending final sign-off for the figure layers.

This snapshot retains the project's [existing MIT notice](LICENSE). [Runtime third-party notices](public/THIRD-PARTY-NOTICES.txt) and the [font license files](public/assets/fonts) accompany the build.

## Release snapshot

Captured 2026-12-05T01:44:43+08:00 (Asia/Taipei) from local production, including changes in the working tree. The base commit was `59c76da3e712cf21a00faeec64058a76825031dd`. The captured source inputs had SHA-256 identity `4a1fe3d3969eac686b83f903b7fa681496266f971eebc0031f4522e355ee0e2d` before release-only packaging adjustments.
