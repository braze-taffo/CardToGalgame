#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectPngTransparency } from './lib/png-codec.mjs';

export const ALLOWED_THEME_PRESETS = new Set([
  'jp-sky-breeze',
  'jp-sakura-milk',
  'jp-sunlit-campus',
  'jp-parchment-light',
  'jp-moonlit-calm',
]);

export const ALLOWED_MODULES = new Set([
  'relationship',
  'phone',
  'schedule',
  'map',
  'inventory',
]);

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

export function validateBlueprint(blueprint, { assetsDir = null, strictAssets = false } = {}) {
  const errors = [];
  const warnings = [];
  const assetChecks = [];

  if (!blueprint || typeof blueprint !== 'object') {
    return { ok: false, errors: ['Blueprint must be a JSON object'], warnings, assetChecks };
  }

  // 1. Meta
  if (!blueprint.meta?.slug || !ID_RE.test(blueprint.meta.slug)) {
    errors.push('meta.slug is required and must match /^[a-z0-9][a-z0-9_-]{0,47}$/');
  }
  if (!blueprint.meta?.title) errors.push('meta.title is required');
  if (!blueprint.meta?.genre) errors.push('meta.genre is required');
  if (!blueprint.meta?.tone) errors.push('meta.tone is required');

  // 2. Theme preset (locked Japanese bright-pastel baseline)
  if (!ALLOWED_THEME_PRESETS.has(blueprint.themePreset)) {
    errors.push(`themePreset "${blueprint.themePreset}" is invalid. Allowed: ${[...ALLOWED_THEME_PRESETS].join(', ')}`);
  }

  // 3. World & Story Arc (Fixed-Plot vs User-Approved Linear)
  if (!blueprint.world?.setting) errors.push('world.setting is required');
  if (!blueprint.storyArc) {
    errors.push('storyArc is required (must specify plotSource and linear chapters)');
  } else {
    if (!['fixed_plot', 'user_approved_linear'].includes(blueprint.storyArc.plotSource)) {
      errors.push('storyArc.plotSource must be "fixed_plot" or "user_approved_linear"');
    }
    if (!Array.isArray(blueprint.storyArc.chapters) || blueprint.storyArc.chapters.length === 0) {
      errors.push('storyArc.chapters must contain at least 1 chapter');
    } else {
      const chIds = new Set();
      blueprint.storyArc.chapters.forEach((ch, idx) => {
        if (!ch.id || !ID_RE.test(ch.id)) errors.push(`storyArc.chapters[${idx}].id invalid`);
        else if (chIds.has(ch.id)) errors.push(`Duplicate chapter id: ${ch.id}`);
        else chIds.add(ch.id);
        if (!ch.title) errors.push(`storyArc.chapters[${idx}].title is required`);
        if (!ch.objective) errors.push(`storyArc.chapters[${idx}].objective is required`);
      });
    }
  }

  // 4. Modules
  if (!Array.isArray(blueprint.enabledModules)) {
    errors.push('enabledModules must be an array');
  } else {
    for (const m of blueprint.enabledModules) {
      if (!ALLOWED_MODULES.has(m)) {
        errors.push(`Unknown module "${m}". Allowed: ${[...ALLOWED_MODULES].join(', ')}`);
      }
    }
  }

  // 5. Characters
  const charIds = new Set();
  if (!Array.isArray(blueprint.characters) || blueprint.characters.length === 0) {
    errors.push('characters must contain at least 1 character');
  } else {
    blueprint.characters.forEach((c, idx) => {
      if (!c.id || !ID_RE.test(c.id)) errors.push(`characters[${idx}].id invalid`);
      else if (charIds.has(c.id)) errors.push(`Duplicate character id: ${c.id}`);
      else charIds.add(c.id);
      if (!c.name) errors.push(`characters[${idx}].name is required`);
      if (!Array.isArray(c.expressions) || c.expressions.length === 0) {
        errors.push(`characters[${idx}] (${c.id}) must declare at least 1 expression`);
      }
    });
  }

  // 6. Locations
  const locIds = new Set();
  if (!Array.isArray(blueprint.locations) || blueprint.locations.length === 0) {
    errors.push('locations must contain at least 1 location');
  } else {
    blueprint.locations.forEach((l, idx) => {
      if (!l.id || !ID_RE.test(l.id)) errors.push(`locations[${idx}].id invalid`);
      else if (locIds.has(l.id)) errors.push(`Duplicate location id: ${l.id}`);
      else locIds.add(l.id);
      if (!l.name) errors.push(`locations[${idx}].name is required`);
    });
  }

  // 7. Opening scene
  if (!blueprint.opening || !Array.isArray(blueprint.opening.script) || blueprint.opening.script.length === 0) {
    errors.push('opening.script must contain at least 1 Galgame DSL line');
  }

  // 8. Assets validation (anti-SVG art gate + transparent PNG verification)
  const assets = blueprint.assets || {};
  const checkAsset = (label, relPath, { requireTransparent = false, required = true } = {}) => {
    if (!relPath) {
      if (required) errors.push(`Missing asset path for ${label}`);
      return;
    }
    const ext = path.extname(relPath).toLowerCase();
    if (ext === '.svg') {
      errors.push(`SVG artwork is forbidden for ${label} ("${relPath}"). Generate real raster art (PNG/JPG/WebP) instead.`);
      return;
    }
    if (!assetsDir) return;
    const fullPath = path.resolve(assetsDir, relPath);
    if (!fs.existsSync(fullPath)) {
      const msg = `Asset file missing on disk for ${label}: ${relPath}`;
      if (strictAssets) errors.push(msg);
      else warnings.push(msg);
      assetChecks.push({ label, relPath, exists: false });
      return;
    }
    const stat = fs.statSync(fullPath);
    const entry = { label, relPath, exists: true, bytes: stat.size };
    if (requireTransparent) {
      if (ext !== '.png') {
        errors.push(`Transparent sprite/icon ${label} ("${relPath}") must be a .png with alpha channel`);
      } else {
        try {
          const info = inspectPngTransparency(fs.readFileSync(fullPath));
          entry.transparency = info;
          if (!info.hasAlphaChannel || !info.looksTransparent) {
            const msg = `Transparency check failed for ${label} ("${relPath}"): ${info.note}`;
            if (strictAssets) errors.push(msg);
            else warnings.push(msg);
          }
        } catch (err) {
          errors.push(`Failed to inspect PNG ${label} ("${relPath}"): ${err.message}`);
        }
      }
    }
    assetChecks.push(entry);
  };

  if (assets.titleBg) checkAsset('assets.titleBg', assets.titleBg, { required: false });
  if (assets.mapImage) checkAsset('assets.mapImage', assets.mapImage, { required: false });

  for (const [bgId, relPath] of Object.entries(assets.backgrounds || {})) {
    checkAsset(`assets.backgrounds.${bgId}`, relPath, { requireTransparent: false });
  }
  for (const [cgId, relPath] of Object.entries(assets.cgs || {})) {
    checkAsset(`assets.cgs.${cgId}`, relPath, { requireTransparent: false });
  }
  for (const [charId, spriteMap] of Object.entries(assets.sprites || {})) {
    for (const [exprId, relPath] of Object.entries(spriteMap || {})) {
      checkAsset(`assets.sprites.${charId}.${exprId}`, relPath, { requireTransparent: true });
    }
  }
  for (const [charId, relPath] of Object.entries(assets.avatars || {})) {
    checkAsset(`assets.avatars.${charId}`, relPath, { requireTransparent: false });
  }
  for (const [itemId, relPath] of Object.entries(assets.items || {})) {
    checkAsset(`assets.items.${itemId}`, relPath, { requireTransparent: true });
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    assetChecks,
  };
}

// Run as CLI if executed directly
const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  const args = parseArgs(process.argv);
  if (!args.blueprint) {
    console.error('Usage: node cli/validate-blueprint.mjs --blueprint <blueprint.json> [--assets-dir <dir>] [--strict-assets]');
    process.exit(1);
  }
  const bp = JSON.parse(fs.readFileSync(path.resolve(args.blueprint), 'utf8'));
  const result = validateBlueprint(bp, {
    assetsDir: args['assets-dir'] ? path.resolve(args['assets-dir']) : null,
    strictAssets: Boolean(args['strict-assets']),
  });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}
