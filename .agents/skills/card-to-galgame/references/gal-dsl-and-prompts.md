# Galgame DSL & `[TAG:*]` Worldbook Routing Protocol

## 1. Worldbook Tag Routing Architecture

The generated SillyTavern V3 character card intentionally leaves `description`, `personality`, `scenario`, and `system_prompt` empty. All prompt templates and lore live in `character_book.entries` with `constant: false` and explicit `[TAG:*]` trigger keywords.

When the frontend calls `TavernHelper.generate(...)` (or standalone API preview), it prefixes the payload with only the needed tags for the current turn:

- `[TAG:SYSTEM_BASE]` — World setting, tone, rules, custom stats, locations, linear arc overview
- `[TAG:ROLE_DESC]` + `[TAG:ROLE_<CHAR_ID>]` — Active cast profiles only
- `[TAG:CHAPTER_<CHAPTER_ID>]` — Current linear chapter objective, beats, CG hints, and advance condition
- Mode tag:
  - `[TAG:MODE_GAL]` — Visual novel script mode (default)
  - `[TAG:MODE_STORY]` — Light-novel prose reading mode
  - `[TAG:MODE_COMPRESS]` — Lossless structured memory compression
  - `[TAG:MODE_SMS]` / `[TAG:MODE_SOCIAL]` — Only present when `phone` is enabled
  - `[TAG:MODE_PLAN]` / `[TAG:MODE_MORNING]` — Only present when `schedule` is enabled
  - `[TAG:MODE_ITEM]` — Only present when `inventory` is enabled
  - `[TAG:MODE_<CUSTOM>]` — Optional card-specific custom modes

## 2. Galgame Script DSL (`content.script: string[]`)

Every element in `script` is a single staging directive or dialogue line:

### Stage Directives
- `@bg <bg_id>` — Switch scene background (must exist in `<gal_assets>.backgrounds`)
- `@show <char_id> <left|center|right> <expr_id>` — Bring a transparent character sprite onto stage
- `@move <char_id> <left|center|right> [expr_id]` — Reposition sprite and optionally update expression
- `@hide <char_id>` — Remove sprite from stage
- `@cg <cg_id|off>` — Show or dismiss a fullscreen event CG
- `@bgm <bgm_id|stop>` — Play or stop looping background music from `assets.audio.bgm`
- `@sfx <sfx_id>` — Play one-shot sound effect from `assets.audio.sfx` (or built-in UI chime)

### Dialogue & Narration Lines
- `[<char_id>][<expr_id>]台词` — Character line (automatically updates displayed expression)
- `[<char_id>][<expr_id>][<fx>]台词` — Character line with animation (`jump`, `shake`, `blush`, `flash`)
- `[npc|<显示名>]台词` or `[npc|<显示名>][<fx>]台词` — Supporting NPC line
- `[narrator]旁白文本` — Narration / inner monologue (rendered without speaker nameplate)

## 3. Custom Card Modes (`customModes[]`)

If a source card has a distinctive mechanic (e.g., courtroom cross-examination, alchemy crafting, idol live performance), Subagent A2 can declare `customModes: [{ tag, name, prompt }]` in `galgame-blueprint.json`. `worldbook-generator.mjs` automatically compiles each into a `[TAG:MODE_<TAG>]` worldbook entry.
