# Decoupled Asset Pack & Remote Deployment Guide

Every converted Galgame produces **two strictly decoupled deliverables** under `dist/<slug>/`:

1. **Part 1 — Lightweight SillyTavern Card**: `dist/<slug>/card/<slug>-galgame.png` (and `.json`)
   - Small PNG file containing the card cover artwork, `[TAG:*]` Worldbook, and thin `first_mes` loader shell.
2. **Part 2 — Remote Deploy Folder & Large Asset Pack**: `dist/<slug>/remote-deploy/`
   - `index.html` — Compiled single-file Galgame SPA with embedded `game.config.json`
   - `pack-manifest.json` — Pack metadata (`version`, `zipUrl`, `totalBytes`, `sha256`, `fileCount`)
   - `<slug>-assets.zip` — All raster art assets bundled into one archive (scales cleanly to 300MB+ packs!)

## Commercial-Grade Asset Folder Layout (`work/<slug>/assets/`)

Informed by production 300MB+ SillyTavern Galgame packs, organize art and audio into clean functional tiers:

```text
work/<slug>/assets/
├── backgrounds/
│   ├── classroom.png             # 16:9 widescreen (1536x1024), bright pastel low-contrast
│   ├── classroom_sunset.png      # Optional time-of-day variants (morning / sunset / night)
│   └── rooftop.png
├── characters/
│   └── <char_id>/
│       ├── normal.png            # Portrait (1024x1536), TRUE TRANSPARENT PNG (RGBA)
│       ├── happy.png             # Recommend 6–8 core expressions per lead character:
│       ├── shy.png               # normal, happy, shy, surprised, angry, sad, thinking
│       ├── surprised.png
│       ├── angry.png
│       ├── sad.png
│       ├── head.png              # Optional dedicated close-up portrait for SMS/Relationship cards
│       └── chibi.png             # Optional transparent chibi icon for Map/Schedule pins
├── cgs/
│   └── <cg_id>.png               # 16:9 key story event CG illustrations
├── ui/
│   ├── town-map.png              # Illustrated map image (when `map` module is enabled)
│   └── ...                       # Optional custom UI icons / title emblems / mode previews
├── items/
│   └── <item_id>.png             # Square transparent PNG icons (when `inventory` is enabled)
└── audio/                        # Optional BGM & UI SFX layer (engine has gentle built-in UI chimes if omitted)
    ├── bgm_morning.mp3           # Loopable scene BGM triggered via `@bgm bgm_morning`
    ├── bgm_night.mp3
    └── sfx_notify.wav            # Triggered via `@sfx sfx_notify`
```

## WebP Compression & Pre-Pack Hero Preview (`--optimize-webp`)

- Always generate & validate transparent sprites as `.png` first (`validate-blueprint.mjs --strict-assets` verifies true RGBA alpha pixel transparency).
- When packaging large packs with `cli/build-card.mjs`, pass `--optimize-webp` (uses `ffmpeg` `libwebp` quality 90):
  - Converts `.png`/`.jpg` inside `<slug>-assets.zip` into **alpha-preserving `.webp`** — typically reducing pack size by **70%–85%** with virtually lossless visual quality!
  - Automatically copies the title backdrop into `remote-deploy/preview/title-preview.webp` **outside the `.zip`**, so the Remote Asset Pack Downloader displays full-bleed artwork immediately while streaming large 100MB–300MB+ packs.

## Runtime Loading Flow in SillyTavern (Dual Delivery Modes)

Choose the asset delivery strategy based on total compressed pack size so players get fast startup without wasting mobile bandwidth:

### Mode A — Standard Monolithic ZIP-to-IndexedDB (`≤ 80 MB`, Default)
1. User imports `dist/<slug>/card/<slug>-galgame.png` into SillyTavern and starts a chat.
2. Tavern Helper renders `first_mes`, which fetches `index.html` from the configured `--host-url`.
3. The SPA fetches `pack-manifest.json` and checks the browser's **IndexedDB** cache (`version` + `sha256`).
4. On first load (or after a version update), the built-in **Remote Asset Pack Downloader** streams `<slug>-assets.zip` with a live MB progress bar, unzips it in-browser via `fflate`, and stores every asset blob in IndexedDB.
5. On subsequent opens, the game boots instantly from IndexedDB `Blob URL`s with zero network wait. Players can also switch mirror URLs or manually import a local `.zip` pack in Settings.

### Mode B — Tiered Startup + On-Demand Streaming (`> 80 MB` / `100–400+ MB` Open-World Packs)
For massive open-world cards with 100–350+ independent sprites and region backgrounds:
- **Never force mobile users to download a 400 MB monolithic archive just to reach the Title Screen!**
- Serve a lightweight **Startup Bundle (~5–15 MB: title backdrop, UI, starting scenes & initial cast)** on first launch, and fetch other region backgrounds, minor NPC sprites, and codex illustrations **on-demand** as the player travels or summons characters, caching each fetched asset in IndexedDB so revisiting costs 0 bytes.
- Never flash `titleBg` as a fallback scene background while transitioning between locations; hold the previous scene background until the target location asset finishes loading.
- Keep zero orphan/unused files in the pack (`cli/verify-package.mjs` enforces that every packed file is referenced by an active blueprint asset slot).

## Remote Server & CORS Requirements

When uploading `dist/<slug>/remote-deploy/` to Cloudflare R2, AWS S3, Aliyun OSS, GitHub Pages, Vercel, or Nginx:
- Serve over **HTTPS** if SillyTavern runs on HTTPS.
- Enable CORS response header:
  ```http
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, HEAD, OPTIONS
  ```
- Expose `Content-Length` so the browser streaming downloader displays accurate download percentage and speed.

## Local Preview Without SillyTavern

Run the built-in CORS-enabled preview server:

```bash
node cli/preview-server.mjs --dir "dist/<slug>/remote-deploy" --port 4173
```

Open `http://127.0.0.1:4173/index.html` directly in any browser:
- Tests the exact remote `.zip` download -> IndexedDB cache -> Galgame stage flow.
- Runs in **Mock Preview Mode** out of the box, or connect an optional OpenAI-compatible API in Settings to play live without installing SillyTavern.
