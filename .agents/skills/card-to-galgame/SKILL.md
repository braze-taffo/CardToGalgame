---
name: card-to-galgame
description: >-
  Convert an ordinary SillyTavern character card (V2/V3 PNG or JSON) into a
  two-part playable Japanese Galgame release: (1) a lightweight V3 PNG character
  card with a `[TAG:*]` routed Worldbook and remote loader shell, and (2) a
  hosted single-file Galgame SPA plus a large downloadable `.zip` raster art
  asset pack cached in IndexedDB. Use when the user asks to turn a normal
  character card into a Galgame-style SillyTavern card, build a visual novel
  card with transparent sprites and remote asset packs, or orchestrate a
  multi-agent card-to-Galgame conversion.
---

# Card to Galgame — Orchestrator & Acceptance Skill

## Role Boundary (Hard Rule)

The agent reading this skill is strictly the **Lead Orchestrator & Acceptance Gatekeeper**:

- **DO**: Extract the source card via CLI, dispatch specialized subagents with explicit briefs, run the mandatory user story-alignment discussion for open-ended cards, inspect generated artwork and live browser previews side-by-side against bundled reference images, run deterministic validation/build scripts, and reject subpar work back to the responsible subagent.
- **DO NOT**: Hand-write long story outlines, hand-author full character lore or large UI codebases yourself, substitute SVG drawings for raster art, or skip user approval on open-ended cards.

## Mandatory Runtime Infrastructure (Hard Requirement)

Every converted Galgame card MUST preserve the full SillyTavern runtime architecture defined in [references/runtime-architecture.md](./references/runtime-architecture.md):

1. **Inline Launcher Card → Fullscreen Takeover (`100vw × 100dvh`) → Mobile Portrait Guard (`请横置设备`) → Native Fullscreen Prompt → Full-Bleed Loading → Title Screen with `EXIT`** (never cram the 16:9 stage into a narrow SillyTavern chat bubble).
2. **Built-In Format-Guard Preset Injection**: Real `TavernHelper.getPreset('in_use')` / `replacePreset('in_use', ...)` toggle in the Launcher Card + `overrides.chat_history` & dual-stage `injects` (`should_scan: true` with `position: 'none'`) to isolate worldbook routing from raw chat history.
3. **Three-Tier Model Routing with Strict Context Isolation (`large` / `medium` / `small`)**:
   - **NEVER let background tasks collide with or pollute the active turn context!** Serialize calls sharing SillyTavern's default API channel, strip `<think>`/`<reasoning>` blocks and extract balanced JSON objects cleanly, and isolate each tier's prompt payload:
     - **`large` (大模型)**: Story & Galgame演出 (`[TAG:MODE_GAL]` / `[TAG:MODE_STORY]`) — reads worldbook, clean history, and current state to produce dialogue, staging, and choices.
     - **`medium` (中模型)**: Variable/State settlement, schedule/morning/items, and **isolated** 5-turn lossless memory compression (`[TAG:MODE_COMPRESS]` — receives ONLY recent summaries, NEVER full cast worldbook or raw dialogue!).
     - **`small` (小模型)**: SMS/social (`[TAG:MODE_SMS]` / `[TAG:MODE_SOCIAL]`) and **isolated** broken-JSON auto-repair (`responseFixer` — receives ONLY broken JSON + schema, zero chat history, and must reject repairs that alter variable values).
4. **Full Gameplay Variable Settlement & Atomic Retry**: AI-driven turns MUST be able to update all relevant gameplay variables via schema-validated `state_delta` (affection, custom stats, realm/level, resources, inventory, location, profile/title, flags, chapter/ending) — never artificially lock AI to affection-only updates. On parse/truncation failure, preserve pre-turn state so Retry never double-settles.

## Bundled Visual Standard (Anti-AI-Slop Baseline)

Before dispatching any Art or Frontend subagent, enforce the locked Japanese bright-pastel Galgame standard documented in [references/style-presets.md](./references/style-presets.md) and anchored by the 4 bundled reference images:

- [sprite-style-ref.png](./references/style-refs/sprite-style-ref.png) — True transparent-background PNG anime cel sprite (clean thin lineart, bright pastel shading, zero oily gloss).
- [bg-style-ref.png](./references/style-refs/bg-style-ref.png) — Bright, airy, low-contrast pastel daylight background designed to sit behind sprites.
- [ui-dialogue-ref.png](./references/style-refs/ui-dialogue-ref.png) — Milky-white translucent frosted dialogue box, floating pastel speaker pill, serif text, crisp top-left Day pill, bare text bottom-right controls.
- [ui-choice-menu-ref.png](./references/style-refs/ui-choice-menu-ref.png) — Airy translucent milky-white choice bars + frosted right-hand character card with real portrait art and soft sakura/sky-blue progress bars.

**Absolute Visual Red Lines**:
1. Default and strongly prioritize bright, airy, low-saturation pastel Japanese Galgame palettes (`jp-sky-breeze`, `jp-sakura-milk`, `jp-sunlit-campus`, `jp-parchment-light`). Only select `jp-moonlit-calm` when the source card is unmistakably dark/nocturnal mystery—and even then keep it restrained and low-saturation (never dark purple neon cyberpunk slop).
2. **Real raster images everywhere—never SVG art.** Character sprites, expressions, backgrounds, CGs, avatars, map base images, and item icons MUST be raster PNG/JPG/WebP artwork. Character sprites and item icons MUST be **true transparent-background PNGs**.

## End-to-End Orchestration Workflow

### Step 1 — Deterministic Source Extraction (Lead Agent via CLI)

Extract the input `.png` or `.json` character card into an isolated working folder `work/<slug>/source/`:

```bash
node cli/extract-card.mjs --input "<path/to/card.png>" --out "work/<slug>/source"
```

Confirm `work/<slug>/source/source-summary.json` and `cover.png` (if PNG) exist.

### Step 2 — Card Analysis & Adaptation-Mode Classification (Subagent A1)

Dispatch **Subagent A1 (Card Analyst)** using the brief template in [references/subagent-briefs.md](./references/subagent-briefs.md).
Subagent A1 reads `work/<slug>/source/source-summary.json` (and inspects ALL worldbook entries, including characters and locations nested inside faction/region/secret-realm lore entries!) and classifies the source card:

- **`fixed_plot`**: The card already defines a concrete main story arc, milestones/chapters, and ending trajectory. Subagent A1 extracts that exact fixed storyline without inventing conflicting plotlines.
- **`open_ended`** (ordinary persona card OR massive sandbox RPG card):
  - Draft **2–3 distinct linear Galgame story proposals** designed for **at least 1 hour of real gameplay** (5–8 substantial chapters, 25–45 turns, 3–4 endings, key CG moments, adaptive modules, theme preset).
  - If the source card is a **large sandbox / worldbook-rich RPG card** (e.g., 50+ worldbook entries, custom character-creation flow, multi-region exploration), ALSO present an **`open_world_sandbox`** option explaining the full restoration scope (exact count of named characters & scenes mined across all entries, original character-creation fields + blue-light constant lorebook binding, and selectable AI-generated opening presets).

### Step 3 — Mandatory Story-Alignment Gate (Lead Agent + User)

- If classified **`fixed_plot`**: Briefly confirm the extracted linear chapter outline with the user (or proceed directly if the user already asked for faithful adaptation) and move to Step 4.
- If classified **`open_ended`**: **STOP HERE.** Present Subagent A1's proposals clearly to the user. Discuss, adjust, and **obtain explicit user sign-off** on ONE mode (`linear_adaptation` OR `open_world_sandbox`) before launching art generation or blueprint build:
  - **If the user chooses `open_world_sandbox` / Full Restoration**:
    1. **Mine EVERY named character & scene** across the full worldbook (including nested entries), while stripping useless source-card directory dividers and obsolete runtime stubs ("不要塞一堆没有用的东西进去").
    2. **Preserve original character-creation & constant (blue-light) lorebook binding** faithfully (origin, difficulty tiers, talents/stats, bound companions) synced per save slot.
    3. **Provide 3–4 selectable Opening Presets** (location + starting situation + hook) after character creation, and let the **AI dynamically generate the actual opening scene & choices** from the player's profile and chosen preset — never drop players onto an empty map with no guidance, and never force rigid hardcoded opening prose when the user wants AI-driven starts.
    4. **Choose Asset Delivery Mode for Large Packs**: Use standard single-ZIP download for `≤ 80 MB` packs; for `100–400+ MB` open-world packs, use **tiered startup bundle (~5–15 MB) + on-demand per-asset IndexedDB caching** so players do not burn hundreds of MB on first launch (see [references/asset-pack-guide.md](./references/asset-pack-guide.md)).

### Step 4 — Blueprint & Asset Brief Authoring (Subagent A2)

Dispatch **Subagent A2 (Narrative & Systems Architect)** with:
- `source-summary.json`
- The approved linear story arc (or fixed-plot extraction)
- [references/blueprint-schema.md](./references/blueprint-schema.md)
- [references/gal-dsl-and-prompts.md](./references/gal-dsl-and-prompts.md)
- [references/style-presets.md](./references/style-presets.md)

Subagent A2 outputs:
1. `work/<slug>/galgame-blueprint.json` (theme preset, enabled genre-adaptive modules `relationship|phone|schedule|map|inventory`, custom stats, linear `storyArc.chapters[]` + `endings[]`, characters + expressions, locations + map coordinates, opening DSL script, initial module data, asset paths).
2. `work/<slug>/asset-brief.json` (exact image generation specs for every sprite expression, background, CG, map image, and item icon required by the finalized storyline).

Lead Agent validates schema structure (before art exists):

```bash
node cli/validate-blueprint.mjs --blueprint "work/<slug>/galgame-blueprint.json"
```

### Step 5 — Parallel Art Production & Engine Assembly (Subagents B & C)

Once the Blueprint passes structural validation, dispatch **Subagent B** and **Subagent C** in parallel:

- **Subagent B (Art Producer / Image Generator)** — follow [references/subagent-briefs.md](./references/subagent-briefs.md) and [references/asset-pack-guide.md](./references/asset-pack-guide.md):
  - Generate every image listed in `work/<slug>/asset-brief.json` into `work/<slug>/assets/` using the agent's built-in image generator (e.g., ChatGPT Imagine 2.6) or `codex exec` with Codex's built-in `image_gen` tool.
  - Anchor every prompt to the bundled reference images in `references/style-refs/`.
  - All character sprites (`characters/<id>/<expr>.png`) and item icons (`items/<id>.png`) MUST have **true transparent PNG alpha backgrounds**.
- **Subagent C (Engine & Card Integrator)**:
  - Ensure `engine/dist/index.html` is freshly built (`npm run build:engine`). If this card requires a unique genre mechanic beyond the 5 built-in adaptive modules, extend `engine/src/modules/` cleanly while strictly matching `references/style-refs/ui-dialogue-ref.png` and `ui-choice-menu-ref.png`.

### Step 6 — Strict Asset & Build Packaging (Lead Agent / Subagent C via CLI)

1. Run strict asset validation (checks file existence, forbids `.svg` artwork, and verifies true RGBA pixel transparency on every sprite/icon PNG):

```bash
node cli/validate-blueprint.mjs --blueprint "work/<slug>/galgame-blueprint.json" --assets-dir "work/<slug>/assets" --strict-assets
```

2. Build the **Two-Part Deliverable** into `dist/<slug>/`:

```bash
node cli/build-card.mjs \
  --blueprint "work/<slug>/galgame-blueprint.json" \
  --assets-dir "work/<slug>/assets" \
  --cover "work/<slug>/source/cover.png" \
  --out "dist/<slug>" \
  --host-url "https://<your-remote-host>/<slug>/index.html" \
  --strict-assets
```

> For local browser preview or local SillyTavern testing before uploading to a remote server, pass `--host-url "http://127.0.0.1:4173/index.html"` (then rebuild with the final HTTPS URL when deploying).

3. **Mandatory Post-Build Static Verification (No SillyTavern Required — Hard Gate)**:
   Immediately after `cli/build-card.mjs` finishes packaging, you **MUST** run the zero-SillyTavern static package verifier on `dist/<slug>`:

```bash
node cli/verify-package.mjs --dist "dist/<slug>"
```

   This deterministic static check directly inspects the built Part 1 PNG (`chara`/`ccv3` worldbook) + Part 2 `remote-deploy/` (`index.html`, `pack-manifest.json`, `<slug>-assets.zip`) **without opening SillyTavern**, writes both `dist/<slug>/static-verify-report.json` and `dist/<slug>/story-route-map.md`, and enforces **0 errors** across:
   - **Every Character Triggerable**: `[TAG:ROLE_<CHAR_ID>]` enabled in Part 1 worldbook, every declared expression sprite + avatar present in `<slug>-assets.zip`, and DSL `@show` / `[char][expr]` stage mount succeeds for every character & expression.
   - **Every Scene / Location / Background / CG Triggerable**: every location listed in `[TAG:SYSTEM_BASE]`, every `defaultBg` / `backgrounds/*` / `cgs/*` present in `<slug>-assets.zip` and mountable via `@bg` / `@cg`, plus valid `mapX`/`mapY` coordinates when `map` is enabled.
   - **Story Runs End-to-End**: `opening.script` parses and steps cleanly through every displayable line with valid assets and non-empty `opening.choices`; every chapter has an enabled `[TAG:CHAPTER_<ID>]` trigger and passes virtual state-transition + turn-script simulation; every ending is declared in `[TAG:SYSTEM_BASE]` and reaches terminal state cleanly; all core & enabled module `[TAG:MODE_*]` entries exist and `initialModuleData` references only valid characters/locations/items.
   - **Gameplay & Balanced Difficulty (`summary.gameplay`)**: valid stat bounds (`min < max`, `initial` inside range), all numeric thresholds in ending/chapter conditions are mathematically reachable (no impossible `> 100` or trivial already-met gates), at least 2 distinct opening choices, and meaningful ending differentiation.
   - **Correct & Non-Dragging Pacing (`summary.pacing`)**: opening length balanced (2–35 displayable lines before first choice, not abrupt or bloated), every non-final chapter defines a concrete `advanceCondition` so AI knows when to progress, and `[TAG:MODE_GAL]` enforces anti-dragging & anti-skipping pacing rules.
   - **SillyTavern AI Progression Readiness (`summary.sillyTavernAi`)**: built `remote-deploy/index.html` retains `TavernHelper`, `chat_history` override, `should_scan` dual-stage injects, `custom_api` 3-tier routing, `[TAG:MODE_COMPRESS]`, and `responseFixerEnabled`; `[TAG:MODE_GAL]` declares the full progression JSON schema (`script`, `choices`, `state_delta`, `chapter_id`, `ending_id`, `affection`, `stats`, `location_id`); Part 1 `character_book.token_budget` comfortably covers peak per-turn active worldbook entries (`scan_depth >= 2`, zero placeholder URLs).
   - **Companion Preset & Built-In Format Guard (`summary.preset`)**: companion SillyTavern OpenAI preset JSON exists under `dist/<slug>/preset/` (`CardToGalgame-Default.json`, containing enabled `main`, `worldInfoBefore`/`worldInfoAfter`, `chatHistory`, and `<由角色卡注入>Galgame 防掉格式` in `prompts` & `prompt_order`), AND built `index.html` retains live `getPreset` / `replacePreset` format-guard injection hooks.
   - **Mandatory Markdown Character-Route & Story Diagram for the User**: You **MUST** read `dist/<slug>/story-route-map.md` (and refine it if any character-specific branch or open-ended side loop needs clearer labeling) and **render a clean Markdown Mermaid diagram (`flowchart TD`) directly to the user** showing every character's route/intersection, triggerable scenes, chapter milestones, and ending branches. Even if the card is highly open-ended / sandbox-heavy, you **MUST** still draw an approximate macro route map (Opening → Open Exploration Hub / Locations / Side Modules → Character Affinity Gates & Milestones → Ending Directions) so the user can visually inspect every character line at a glance.

   If `static-verify-report.json` reports `ok: false` (or any character/scene/chapter/ending/gameplay/pacing/AI/preset check fails), **STOP**, fix the blueprint/assets/worldbook/preset, rebuild with `cli/build-card.mjs`, and re-run `cli/verify-package.mjs` until `ok: true`.

### Step 7 — Lead Agent Visual & Functional Acceptance Gate

Never deliver before completing ALL 5 checks:

1. **Post-Build Static Trigger, Gameplay, AI-Progression, Preset & Route-Map QA (Mandatory, No SillyTavern Required)**: Confirm `dist/<slug>/static-verify-report.json` reports `ok: true` with `characters`, `scenes`, `chapters`, `endings`, `openingDryRun`, `storySimulation`, `gameplay`, `pacing`, `sillyTavernAi`, and `preset` ALL passing, AND present the Markdown character-route & story Mermaid diagram (`dist/<slug>/story-route-map.md`, covering even approximate routes for highly open-ended cards) directly to the user.
2. **Artwork QA**: Visually inspect generated sprites, backgrounds, and CGs side-by-side with `references/style-refs/`. Reject oily AI gloss, dark muddy tones, character face drift between expressions, or opaque/halo cutout edges back to Subagent B.
3. **Two-Part Package + Preset QA**: Verify `dist/<slug>/build-report.json` reports `roundTripVerified: true` for Part 1 (`dist/<slug>/card/<slug>-galgame.png`), lists Part 2 (`dist/<slug>/remote-deploy/index.html`, `pack-manifest.json`, `<slug>-assets.zip`), and confirms `companion_preset.included: true` (`dist/<slug>/preset/CardToGalgame-Default.json`).
4. **Real Local SillyTavern Acceptance QA (When verifying live UI/host behavior)**:
   - Never rely solely on standalone mock preview to verify iframe sizing, fullscreen takeover, preset injection, or live host rendering!
   - Ensure the workspace's local SillyTavern QA sandbox (`st-sandbox/SillyTavern/`, with `JS-Slash-Runner` + `CardToGalgame-Default` preset) is configured and running:
     ```bash
     node cli/setup-st-sandbox.mjs --import-card "dist/<slug>/card/<slug>-galgame.png"
     node cli/preview-server.mjs --dir "dist/<slug>/remote-deploy" --port 4173
     # Start local SillyTavern at http://127.0.0.1:8000 (from st-sandbox/SillyTavern)
     ```
   - Open `http://127.0.0.1:8000` in a real browser (via browser subagent), open the imported card in SillyTavern, and verify **both desktop and mobile (`390x844` portrait → `844x390` landscape)**:
     - Compact inline **Launcher Card** (`欢迎进入游戏`, real `酒馆预设已联动` + `酒馆助手版本检测`, `远程美术资源包`, `三级模型分层路由`) renders cleanly inside SillyTavern's chat bubble without bottom button clipping;
     - Clicking `进入全屏游戏` truly hides SillyTavern's `#top-bar`, `#top-settings-holder`, `#form_sheld`, and expands the iframe edge-to-edge (`100vw × 100dvh`), shows `请横置设备` in mobile portrait, downloads & caches `<slug>-assets.zip` into IndexedDB over the full-bleed gallery screen, and `EXIT` cleanly restores SillyTavern's chat UI;
     - Title screen, transparent WebP sprites over pastel backgrounds, dialogue box (single-line utility bar), choice bars, floating affinity/stat toasts, 3-tier AI model settings modal, and every enabled adaptive module panel match `references/style-refs/` with 0 console errors.
5. **Delivery Handoff**: Present both deliverables clearly to the user:
   - **Part 1**: `dist/<slug>/card/<slug>-galgame.png` (import into SillyTavern)
   - **Part 2**: `dist/<slug>/remote-deploy/` (upload folder to remote HTTPS static server / R2 / OSS / Nginx with CORS enabled, or test locally with `cli/preview-server.mjs`).
