# Bubble Typewriter · 像素打字机

[Try the editor](https://bokboksing.github.io/XuWeiqing.github.io/apps/typewriter/index.html) · [Explore the 3D portfolio](https://bokboksing.github.io/XuWeiqing.github.io/) · [Bubble Sea](https://github.com/BokbokSing/Bubble-Sea)

Write a message in floating pixel letters. Tap a letter to edit the word, drag a whole line across the water, or pop a single letter while the others stay in place.

<p align="center">
  <img src="docs/start.png" width="36%" alt="A two-line Hello World message in pixel bubbles above a bottle and wand">
  <img src="docs/gallery.png" width="36%" alt="The gallery of bubble illustrations and the option to add a photo">
</p>

## Make a card

The interface is in Chinese. Tap **HELLO, WORLD!** to change the sample, or tap open water to start a new line. Tap the water again to finish editing. Drag a side handle to wrap the text or a corner to scale it.

Open **图鉴** to add a drawing or crop a photo into a bubble. Try **吹一遍** to replay the scene, then choose **保存** to export a PNG with the underwater background or as a transparent sticker. Drafts stay on the device.

## How the text stays editable

The visible letters are individual graphics. A native text field handles the keyboard, cursor and Chinese input method. The editor maps each tap back to a position in the text. Moving the view to accommodate a phone keyboard leaves the saved layout intact.

- [Text model](src/typewriter/model.ts) calculates line breaks, letter positions and cursor hit areas.
- [Editor](src/typewriter/Typewriter.tsx) coordinates typing, touch gestures and selection.
- [Draft storage](src/typewriter/storage.ts) and [history](src/typewriter/useDocument.ts) handle local saving, undo and recovery.
- [Export](src/typewriter/export.ts) renders the composition to an image.

## Run locally

Use Node.js 22.13 or newer. The project uses React, TypeScript and Vite.

```sh
npm ci
npm run dev
```

Open [localhost:4177](http://localhost:4177/). To check the production build and run the browser tests, use the following commands.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The web build is in `dist/typewriter/`. The browser tests start their own preview and exercise text input, gestures, photo cropping and storage recovery. The optional `npm run build:xhs` command builds the Xiaohongshu mini tool in `dist/typewriter-xhs/`.

Pixel artwork is credited in [the app](src/attribution.ts). Bundled font credits and licenses are in [public/fonts](public/fonts/).
