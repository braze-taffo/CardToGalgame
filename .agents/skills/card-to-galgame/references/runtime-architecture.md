# Mandatory Runtime Architecture Specification

Every Galgame card built by `card-to-galgame` MUST ship with these non-negotiable SillyTavern runtime guarantees (already implemented in `engine/` and enforced during Lead Agent QA).

---

## 1. Inline Launcher → Fullscreen Takeover → Mobile Orientation Guard

Never render the 16:9 Galgame stage directly inside SillyTavern's narrow chat bubble.

1. **Phase 0 — Inline Launcher Card (`LauncherCard.tsx`)**:
   - Fits comfortably inside a narrow mobile chat bubble (`max-width: 390px`, zero horizontal overflow).
   - Displays live preflight checks:
     - **使用预设检测**：reads `TavernHelper.getPreset('in_use')`, detects whether `<由角色卡注入>Galgame 防掉格式` is present, and offers one-click inject / withdraw via `TavernHelper.replacePreset('in_use', ...)`.
     - **酒馆助手版本检测**：reads `TavernHelper.getTavernHelperVersion()`.
     - **远程美术资源包检测**：shows remote version + size MB (or cached status) without downloading the big `.zip` until the user clicks Enter.
     - **三级模型分层路由**：shows current `大 / 中 / 小` model bindings with a direct button to configure models.
2. **Phase 1 — True SillyTavern Fullscreen Takeover (`wide-mode.ts`)**:
   - **Why setting `position: fixed` on `iframe` alone fails**: SillyTavern puts `#top-bar`, `#top-settings-holder`, `#form_sheld` (including quick-reply bars), `#sheld`, `#chat`, and `.TH-render` in separate stacking contexts with `--topBarBlockSize` offsets.
   - **Verified Tavern Helper pattern**: Inject a single scoped `<style id="ctg-wide-mode-style">` into `window.parent.document.head` keyed by `body:has(#<iframeId>)`:
     - In `preview` mode (`!hasEntered`): sets `#<iframeId>` height (`540px`) so the inline Launcher Card and its bottom enter button are never clipped.
     - In `wide` mode (`hasEntered`): hides `#top-bar`, `#top-settings-holder`, `#form_sheld`, `#send_form`, `#qr--bar`, `#left-nav-panel`, `#right-nav-panel`, sibling `.mes`, avatars, and swipe arrows (`display: none !important`), sets `--topBarBlockSize: 0px`, and expands `#sheld`, `#chat`, `.mes`, `.mes_block`, `.mes_text`, `.TH-render`, and `#<iframeId>` to true edge-to-edge `100vw × 100dvh`.
   - Clicking **`EXIT` / 返回酒馆** atomically reverts/removes that single `<style>` tag, restoring 100% of SillyTavern's chrome with zero leftover inline styles.
3. **Mobile Portrait Guard & Native Fullscreen Prompt**:
   - Whenever `window.innerHeight > window.innerWidth * 1.05` inside fullscreen wide mode, displays the bright pastel **「TIPS · 请横置设备」** blocker (with escape hatch).
   - On touch mobile landscape, prompts **「进入全屏模式？」** to invoke `requestFullscreen()` cleanly.
4. **Full-Bleed Gallery Loading (`PackDownloadOverlay.tsx`)**:
   - Displays the pre-pack `preview/title-preview.webp` fullscreen with a bold bottom-left `%` progress readout while streaming and unzipping `<slug>-assets.zip` into IndexedDB.

---

## 2. SillyTavern Prompt Isolation & Built-In Format Guard

When calling `TavernHelper.generate(...)` inside SillyTavern:

- **MUST use `overrides.chat_history`** so SillyTavern's raw HTML `first_mes` loader and unrelated chat floors NEVER leak into the LLM prompt.
- **MUST use dual-entry `injects`**:
  1. `{ role: 'system', content: stateAndAssetsContext, position: 'in_chat', depth: 0, should_scan: false }`
  2. `{ role: 'system', content: activeTags.join('\n'), position: 'none', depth: 0, should_scan: true }` — triggers `[TAG:SYSTEM_BASE]`, `[TAG:ROLE_*]`, `[TAG:CHAPTER_*]`, `[TAG:MODE_*]` worldbook entries without dumping ugly `[TAG:...]` strings into the visible prompt.
- **Built-In Preset Guard (`preset-guard.ts`)**: injects `<由角色卡注入>Galgame 防掉格式` into `TavernHelper.getPreset('in_use')` on demand and withdraws it cleanly when toggled off.

---

## 3. Three-Tier AI Model Routing & Strict Context Isolation (`large` / `medium` / `small`)

The engine separates AI work into **3 independently configurable model tiers**, each configurable to either **follow SillyTavern's active default API** OR bind to **any custom OpenAI-compatible API source + model** (passed natively via `TavernHelper.generate({ custom_api })` inside SillyTavern, or called directly in zero-SillyTavern standalone preview).

**Hard Isolation & Queueing Rules (Preventing 5th-Turn Crashes & Context Pollution)**:
1. **Per-Channel Serialized Queue (`sillytavern-default` vs. distinct custom endpoints)**: When multiple tiers share SillyTavern's default API channel, requests MUST be serialized through a promise queue so background `[TAG:MODE_COMPRESS]` on Turn 5 NEVER races against or overwrites temporary prompt injections of the player's next turn.
2. **Zero Cross-Tier Context Pollution**:
   - **`large` (大模型)**: Receives `[TAG:SYSTEM_BASE]`, `[TAG:ROLE_*]`, `[TAG:CHAPTER_*]`, `[TAG:MODE_GAL]` / `[TAG:MODE_STORY]`, current state, and clean story history. Generates dialogue, staging, and choices.
   - **`medium` (中模型)**: Receives ONLY the minimal context needed for its task — `[TAG:MODE_COMPRESS]` receives ONLY recent summaries + compression schema (NEVER full cast worldbook or raw chat history); state settlement / schedule / morning / item calls read only the current action/outcome + relevant state slice.
   - **`small` (小模型)**: SMS/social receives ONLY the active character's profile + thread; `responseFixer` JSON repair receives ONLY the broken raw string + strict JSON schema (zero chat history or worldbook) and MUST reject repairs that silently alter settled numeric variables.
3. **Reasoning-Safe Balanced JSON Extraction (`json-repair.ts`)**:
   - Always strip `<think>...</think>`, `<reasoning>...</reasoning>`, and `<thought>...</thought>` blocks BEFORE extracting JSON so braces inside model thinking never break parsing.
   - Scan all balanced top-level `{ ... }` objects while respecting quoted string escapes and parse from the last valid object backward (handles multi-block outputs cleanly).
   - Distinguish diagnostic failure classes (`EMPTY_RESPONSE`, `EMPTY_AFTER_THINK`, `TRUNCATED_JSON`, `INVALID_JSON`) in AI Request Logs, and preserve pre-turn state on error so Retry never double-settles variables or saves.

| Tier | Label | Assigned Tasks & Mode Tags | Context Scope |
| :--- | :--- | :--- | :--- |
| `large` | **大模型** | Main story progression, Galgame script (`[TAG:MODE_GAL]`), Novel prose (`[TAG:MODE_STORY]`), branching choices | Worldbook + chapter guidance + clean story history + current state |
| `medium` | **中模型** | State/variable settlement, daily schedule (`[TAG:MODE_PLAN]`), morning briefing (`[TAG:MODE_MORNING]`), item/clue drops (`[TAG:MODE_ITEM]`), automatic lossless memory compression (`[TAG:MODE_COMPRESS]`) every 5 turns | Task-minimal slice ONLY (`MODE_COMPRESS` gets ONLY recent summaries) |
| `small` | **小模型** | Fast high-frequency interactions: private SMS (`[TAG:MODE_SMS]`), social feed replies (`[TAG:MODE_SOCIAL]`), and automatic broken-JSON repair (`responseFixer`) | Active SMS character only / broken JSON + schema only |

---

## 4. Full Variable Settlement, Affinity Feedback & Long-Session Memory

- **Dynamic Branching & Full Variable Updates**: Live AI turns MUST be able to settle all gameplay variables via validated `state_delta` (`affection`, `stats`, resources/realm/level, `location_id`, `flags_set`, `chapter_id`, `ending_id`, `items_gain`, and character profile updates when applicable)—never artificially restrict AI to affection-only updates. The UI surfaces crisp pastel floating notifications (`角色 好感度 +5 ♥`, `数值变动`, `章节推进`).
- **Transactional Failure Recovery**: If either narrative generation or medium-tier state settlement returns truncated/invalid output, preserve the pre-turn save state atomically and offer **Retry** (reusing already-generated narrative when only settlement failed, never double-settling!).
- **Auto Memory Compression**: Every 5 completed turns in live AI mode, the engine enqueues an isolated `[TAG:MODE_COMPRESS]` call on the `medium` tier and appends structured facts/hooks/openLoops to `state.memory`, sustaining **1+ hour (25–45+ turn)** playthroughs without context decay.

---

## 5. Local SillyTavern QA Sandbox (`st-sandbox/`)

Standalone browser preview cannot reproduce SillyTavern's `#sheld` / `#top-settings-holder` / `#form_sheld` stacking contexts, Tavern Helper's iframe auto-sizing, or real `getPreset('in_use')` / `replacePreset` calls. Always maintain and test against the local QA sandbox:

- **SillyTavern**: `st-sandbox/SillyTavern/` (gitignored, port `8000`, `browserLaunch.enabled: false`)
- **Tavern Helper (JS-Slash-Runner)**: installed in `st-sandbox/SillyTavern/data/default-user/extensions/JS-Slash-Runner/`
- **Pre-configured Galgame Prompt Preset**: `presets/CardToGalgame-Default.json` (installed to `data/default-user/OpenAI Settings/` and set as active `preset_settings_openai` by `node cli/setup-st-sandbox.mjs`)
- **One-command sandbox sync & card import**:
  ```bash
  node cli/setup-st-sandbox.mjs --import-card "dist/<slug>/card/<slug>-galgame.png"
  ```
