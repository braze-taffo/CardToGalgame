# Locked Visual Presets & Anti-AI-Slop Standard

All generated Galgames default to **crisp, bright, low-saturation pastel Japanese visual novel aesthetics** (inspired by Yuzusoft, Key, and classic Japanese light-novel Galgames).

## Mandatory Visual Reference Images

Every Art Producer, Frontend Integrator, and Lead Agent QA pass MUST consult these 4 bundled images inside `references/style-refs/`:

| File | Role | What to Match |
| :--- | :--- | :--- |
| `style-refs/sprite-style-ref.png` | Transparent Sprite Anchor | Delicate thin anime cel lineart, soft bright pastel cel-shading, warm gentle blush, zero oily specular skin, **100% true alpha transparency** |
| `style-refs/bg-style-ref.png` | Background Painting Anchor | Airy sunlit pastel sky & foliage, intentionally low contrast and soft haze so foreground sprites pop cleanly |
| `style-refs/ui-dialogue-ref.png` | Stage & Dialogue Box Anchor | Milky-white translucent frosted bottom box, thin sky-blue 1.5px border + white inner highlight, floating rounded pastel speaker pill, calm serif dialogue typography, tiny top-left Day pill, bare minimal text utility links (`Log Auto Save`) |
| `style-refs/ui-choice-menu-ref.png` | Choice & Status Drawer Anchor | Wide translucent milky-white centered choice bars, frosted right-hand character profile card with real artwork portrait and soft sakura-pink / sky-blue pastel bars |

## The 5 Locked Theme Presets (`themePreset`)

1. **`jp-sky-breeze` (DEFAULT — Primary Choice)**
   - Palette: Cloud-white frosted glass (`#FFFFFFEB`), pale sky-blue border (`#93C5FD`), slate-blue serif ink (`#273649`), soft sakura secondary (`#F49CB3`).
   - Best for: General romance, seaside/town life, slice-of-life, modern school, lighthearted adventure.
   - Art prompt anchor: `bright airy Japanese visual novel cel anime art, pale sky blue and milky cream daylight palette, crisp thin lineart, soft watercolor-like cel shading, low saturation, gentle sunlight`.

2. **`jp-sakura-milk`**
   - Palette: Warm milk-white (`#FFFDFCEB`), soft sakura-pink border (`#F4A5B8`), warm cocoa-slate text (`#43343A`).
   - Best for: Pure romance, spring campus, sweet comedy, daily dating.
   - Art prompt anchor: `soft sakura pink and warm milk-white Japanese romance Galgame cel art, delicate pastel lighting, airy spring petals, clean thin anime lineart, low contrast background`.

3. **`jp-sunlit-campus`**
   - Palette: Fresh mint-white (`#FCFFFDEB`), pastel mint border (`#7CCFB8`), soft lemon-cream accents (`#F0B86E`), deep pine-slate text (`#283D37`).
   - Best for: Club activities, campus simulation, energetic comedy, summer youth.
   - Art prompt anchor: `crisp sunlit Japanese summer school visual novel art, pale mint and sky-cream daylight, transparent clean cel shading, lively expressive anime style`.

4. **`jp-parchment-light`**
   - Palette: Pale ivory parchment (`#FCF9F1ED`), champagne-gold hairline (`#C9A96E`), warm charcoal-brown text (`#3B3329`).
   - Best for: Fantasy academy, light isekai, eastern/historical romance, gentle fairy tales.
   - Art prompt anchor: `bright pastel watercolor fantasy visual novel illustration, morning pale gold and ivory daylight, delicate anime lineart, light storybook charm, zero dark gritty mud`.

5. **`jp-moonlit-calm` (Restricted Override Only)**
   - Palette: Restrained slate-mist (`#1E293BE0`), pale silver-blue hairline (`#BAD2EC`), soft ice-white text (`#EEF4FB`).
   - **Use ONLY when the source card is unmistakably nocturnal mystery / supernatural night drama.** Even here, keep saturation calm and refined—never neon purple/cyan cyberpunk glow.

## Canon Atmosphere & Regional Tone Fidelity

While the UI chrome and cel-art linework always maintain clean, legible Japanese visual novel polish (zero dark purple neon AI-slop, zero oily skin gloss), **do NOT wash out iconic regional atmosphere in large fantasy/xianxia/mystery worlds**:
- Volcanic ash wastelands, polar blizzards, solemn heavenly palaces, or eerie forbidden realms MUST retain their canon environmental cues (ash/embers, snowstorm wind, solemn architectural scale, mist) within crisp, readable anime illustration lighting rather than turning every region into a cheerful picnic park.
- Always cross-check generated backgrounds and character outfits against the source card's exact lore descriptions before approving.

## Instant Rejection Checklist (Anti-AI-Slop QA)

Lead Agent MUST reject and send back any asset or UI screenshot exhibiting:
- Dark black/purple/cyan neon glowing cards or rainbow gradient buttons
- Over-rendered glossy/plastic/oily AI skin highlights or muddy high-contrast dark shadows
- Fake white/checkerboard backgrounds on sprites or item icons (`validate-blueprint.mjs --strict-assets` also blocks these automatically)
- Hand-drawn SVG illustrations standing in for backgrounds, characters, maps, or items
- Inconsistent character hair/eye/outfit details across expression variants
