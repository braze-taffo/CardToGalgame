# Subagent Delegation Briefs

The Lead Agent uses these templates to dispatch work cleanly without doing creative production itself.

---

## 1. Subagent A1 — Card Analyst & Plot-Type Classifier

**Goal**: Inspect `work/<slug>/source/source-summary.json` and determine whether the source card is `fixed_plot` or `open_ended`.

**Brief**:
- Read `work/<slug>/source/source-summary.json` completely.
- Determine `plotType`:
  - `fixed_plot`: Card explicitly lays out a concrete story arc, chapters/stages, major events, and ending conditions. Extract the exact chapter structure faithfully.
  - `open_ended`: Card provides persona, lore, and opening greeting without a fixed mid/late-game storyline. Draft **2 to 3 distinct full-length linear Galgame story proposals** targeting **≥ 60 minutes of real gameplay** (not a short demo). Each proposal must specify:
    1. Core hook & emotional arc (1–2 sentences)
    2. **5–8 substantial linear chapters** (each with clear objective, 3–5 distinct key beats/events, location shifts, rising conflict/turning points, and explicit chapter-advance gate so the LLM never rushes straight to the ending in 3 turns)
    3. **3–4 planned endings** (e.g., True / Good / Normal / Bittersweet, gated by explicit chapter completion + affinity/stat thresholds)
    4. Recommended `themePreset` (prefer `jp-sky-breeze`, `jp-sakura-milk`, `jp-sunlit-campus`, `jp-parchment-light`; only use `jp-moonlit-calm` if explicitly dark mystery)
    5. Recommended `enabledModules` subset from `relationship`, `phone`, `schedule`, `map`, `inventory` tailored to this card's genre, plus side interactions (SMS threads, daily schedule events, collectible clues/keepsakes) that enrich the 1+ hour loop.
- Return a concise structured markdown report for the Lead Agent to present to the user.

---

## 2. Subagent A2 — Narrative & Systems Architect

**Goal**: Turn the approved storyline + `source-summary.json` into `work/<slug>/galgame-blueprint.json` and `work/<slug>/asset-brief.json`.

**Brief**:
- Read `work/<slug>/source/source-summary.json`, `references/blueprint-schema.md`, `references/gal-dsl-and-prompts.md`, and `references/style-presets.md`.
- Write `work/<slug>/galgame-blueprint.json`:
  - Tailor `stats[]`, `enabledModules[]`, `locations[]`, `characters[]`, `storyArc.chapters[]`, `storyArc.endings[]`, and `opening.script[]` to the exact card and approved linear story.
  - Every asset path in `assets` must use `.png`, `.jpg`, or `.webp` (NEVER `.svg`).
  - Character sprites (`assets.sprites.<charId>.<exprId>`) and item icons (`assets.items.<itemId>`) must be `.png` paths.
- Write `work/<slug>/asset-brief.json` listing every required image with:
  - `outputPath` (relative to `work/<slug>/assets/`)
  - `kind`: `sprite` | `background` | `cg` | `map` | `item` | `titleBg` | `avatar`
  - `transparent`: `true` for `sprite` and `item`, `false` otherwise
  - `size`: e.g. `1024x1536` for sprites, `1536x1024` for backgrounds/CGs/maps, `1024x1024` for item icons/avatars
  - `styleRef`: path to the corresponding reference image in `.agents/skills/card-to-galgame/references/style-refs/`
  - `prompt`: crisp, character-consistent prompt matching the chosen Japanese bright-pastel preset.

---

## 3. Subagent B — Art Producer (Image Generation & Transparent Sprites)

**Goal**: Generate every raster asset in `work/<slug>/asset-brief.json` into `work/<slug>/assets/` with zero AI-slop and genuine transparent PNG backgrounds for sprites & item icons.

### Execution Path A — Native Image Generator (e.g., ChatGPT Imagine 2.6)
- Inspect `references/style-refs/sprite-style-ref.png` and `references/style-refs/bg-style-ref.png` first (and `work/<slug>/source/cover.png` for character visual continuity).
- Generate each asset in `asset-brief.json` as its own call; for character expressions of the same character, lock facial structure, hair, ribbon/accessories, and outfit strictly to the first generated base sprite (use image-edit mode on the base sprite when changing only facial expression/hand gesture!).
- Request a **true transparent PNG background** for all `sprite` and `item` assets.

### Execution Path B — Local `codex-cli` Subagent (Antigravity / CLI environments)
When running inside an environment like Antigravity that delegates image generation to local `codex`:
- Invoke non-interactive Codex CLI:
  ```powershell
  Get-Content -Raw '<prompt-file>' | codex exec -m gpt-6.2-sol -c model_reasoning_effort="medium" -s workspace-write --skip-git-repo-check -C '<workspace-root>' -o '<result-log>' -
  ```
- **Verified Codex `image_gen` Best Practices**:
  1. Instruct Codex to use its built-in `image_gen` tool (no `OPENAI_API_KEY` required) and request a **true transparent background** for sprites/icons.
  2. For expression variants (`happy`, `shy`, `surprised`, etc.), instruct Codex to generate the base `normal` sprite first, then use built-in image editing on that base sprite (`change only facial expression and subtle pose; keep hair, outfit, framing, and transparent background identical`) to guarantee 100% character consistency!
  3. **Windows Sandbox Best Practice**: Instruct Codex to use ONLY its built-in `view_image` and `image_gen` tools without running PowerShell copy commands (which can hit sandbox errors on Windows or `.agents/` read-only paths). Codex prints its `session id` and image mapping, and the Lead Agent copies the generated PNGs from `$CODEX_HOME/generated_images/<session-id>/` into `work/<slug>/assets/` and immediately validates transparency via `validate-blueprint.mjs --strict-assets`.
  4. Never draw SVG placeholders. Every asset must be a real generated PNG/JPG/WebP.

### Execution Path C — High-Volume Batch Backends (> 30 Images / Open-World Packs)
When a large open-world conversion requires dozens or hundreds of independent raster assets (e.g., 50–350+ characters & scenes):
1. **Ask Before Grinding Slowly**: Proactively ask the user whether to stay on built-in image generation or connect an authorized batch image backend (such as local ComfyUI or an OpenAI-compatible image API like Volcengine Ark / Doubao-Seedream). Never ask users to paste secrets into files—keep credentials in runtime env or temporary session config only.
2. **Smoke-Test First (1 Sprite + 1 Background)**: Before running any bulk queue on a newly connected backend, generate **exactly 1 transparent character sprite + 1 scene background**, inspect style fidelity, true RGBA alpha transparency, and output path, and only launch the batch after both pass QA.
3. **Quota-Resumable Progress Tracking (`work/<slug>/art-coverage.json`)**: Record every completed & verified asset in `work/<slug>/art-coverage.json`. If a batch API hits a daily/account quota limit (`AccountQuotaExceeded` / HTTP 429), immediately stop gracefully, preserve all verified assets on disk, report exact `completed / remaining` counts, and resume cleanly with subagents or after quota reset without re-generating already-passed files.
4. **Canon Fidelity Disclosure**: Faithfully preserve original worldbook character descriptions and iconic scene landmarks/atmosphere; if any minor source-card character lacks a physical description, design their appearance consistent with their faction/role and explicitly list inferred characters in the coverage report.
5. **Zero Dead Assets**: Never pack unreferenced filler art into `<slug>-assets.zip`; every generated image must map to a triggerable character, scene/background, CG, map, item, or gallery/codex slot verified by `cli/verify-package.mjs`.

---

## 4. Subagent C — Engine & Card Integrator

**Goal**: Verify/extend the engine if needed, run strict validation, and package both deliverables.

**Brief**:
- First inspect `references/style-refs/ui-dialogue-ref.png` and `references/style-refs/ui-choice-menu-ref.png`.
- Only modify `engine/src/` if the Blueprint introduces a genuinely unique gameplay panel not covered by the 5 built-in adaptive modules (`relationship`, `phone`, `schedule`, `map`, `inventory`); keep all new UI faithful to the locked bright-pastel Japanese Galgame aesthetic.
- Run `npm run build:engine` to compile `engine/dist/index.html`.
- Run `node cli/validate-blueprint.mjs --blueprint work/<slug>/galgame-blueprint.json --assets-dir work/<slug>/assets --strict-assets`.
- Run `node cli/build-card.mjs` to emit:
  - Part 1: `dist/<slug>/card/<slug>-galgame.png` & `.json`
  - Part 2: `dist/<slug>/remote-deploy/` (`index.html`, `pack-manifest.json`, `<slug>-assets.zip`)
  - Companion Preset: `dist/<slug>/preset/CardToGalgame-Default.json`
- **Mandatory Post-Build Static Verification & Route Map (No SillyTavern needed)**: Run `node cli/verify-package.mjs --dist dist/<slug>` and confirm `dist/<slug>/static-verify-report.json` has `ok: true` — verifying every character & expression trigger, every scene/location/background/CG trigger, opening DSL playback, full chapter-by-chapter & ending story progression, gameplay & difficulty balance, non-dragging chapter pacing, SillyTavern AI-progression readiness (hooks, JSON schema, worldbook token budget), companion preset + built-in format-guard presence, and generating `dist/<slug>/story-route-map.md` (Mermaid character-route & story diagram, including approximate hub/milestone flow for open-ended cards). Fix any reported error and re-pack before handing off.
- Report `dist/<slug>/build-report.json`, `dist/<slug>/static-verify-report.json`, and `dist/<slug>/story-route-map.md` back to the Lead Agent so the Lead Agent can present the Markdown route diagram to the user.
