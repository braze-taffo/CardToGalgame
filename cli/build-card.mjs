#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { embedCardIntoPng, extractCardPayloadsFromPng } from './lib/png-codec.mjs';
import { packAssetsToZip, sha256Hex } from './lib/zip-packer.mjs';
import { generateWorldbook } from './lib/worldbook-generator.mjs';
import { generateLoaderShell } from './lib/loader-shell.mjs';
import { validateBlueprint } from './validate-blueprint.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function remapAssetPaths(node, renameMap) {
  if (typeof node === 'string') {
    const norm = node.replace(/\\/g, '/').replace(/^\/+/, '');
    return renameMap.get(norm) || norm;
  }
  if (Array.isArray(node)) return node.map((v) => remapAssetPaths(v, renameMap));
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) out[k] = remapAssetPaths(v, renameMap);
    return out;
  }
  return node;
}

function stageOptimizedWebpDir(srcAssetsDir) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctg-webp-'));
  const renameMap = new Map();

  function walk(curDir) {
    for (const entry of fs.readdirSync(curDir, { withFileTypes: true })) {
      const full = path.join(curDir, entry.name);
      const rel = path.relative(srcAssetsDir, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        fs.mkdirSync(path.join(tmpDir, rel), { recursive: true });
        walk(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (ext === '.png' || ext === '.jpg' || ext === '.jpeg') {
          const webpRel = rel.replace(/\.(png|jpe?g)$/i, '.webp');
          const dst = path.join(tmpDir, webpRel);
          fs.mkdirSync(path.dirname(dst), { recursive: true });
          execFileSync(
            'ffmpeg',
            ['-hide_banner', '-loglevel', 'error', '-y', '-i', full, '-c:v', 'libwebp', '-quality', '90', '-compression_level', '5', dst],
            { stdio: 'pipe' }
          );
          renameMap.set(rel, webpRel);
        } else {
          const dst = path.join(tmpDir, rel);
          fs.mkdirSync(path.dirname(dst), { recursive: true });
          fs.copyFileSync(full, dst);
        }
      }
    }
  }

  walk(srcAssetsDir);
  return { tmpDir, renameMap };
}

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

function buildGameConfig(blueprint, { packManifestUrl, previewBgUrl, worldbookEntries }) {
  return {
    schemaVersion: 1,
    slug: blueprint.meta.slug,
    meta: blueprint.meta,
    themePreset: blueprint.themePreset || 'jp-sky-breeze',
    themeOverrides: blueprint.themeOverrides || {},
    protagonist: blueprint.protagonist || { name: '主角', description: '' },
    world: blueprint.world,
    storyArc: blueprint.storyArc,
    enabledModules: blueprint.enabledModules || ['relationship'],
    stats: blueprint.stats || [],
    characters: blueprint.characters,
    locations: blueprint.locations,
    opening: blueprint.opening,
    initialModuleData: blueprint.initialModuleData || {},
    assets: blueprint.assets || {},
    packManifestUrl,
    previewBgUrl,
    // Included for zero-SillyTavern standalone preview API routing
    worldbookEntries: worldbookEntries.map((e) => ({
      keys: e.keys,
      comment: e.comment,
      content: e.content,
      order: e.insertion_order,
    })),
  };
}

function injectConfigIntoHtml(templateHtml, gameConfig) {
  const serialized = JSON.stringify(gameConfig).replace(/<\//g, '<\\/');
  const snippet = `<script>window.__CARDTOGAME_CONFIG__ = ${serialized};</script>`;
  if (templateHtml.includes('<!--CARDTOGAME_CONFIG-->')) {
    return templateHtml.replace('<!--CARDTOGAME_CONFIG-->', snippet);
  }
  return templateHtml.replace('</head>', `${snippet}\n</head>`);
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.blueprint || !args['assets-dir'] || !args.cover || !args.out || !args['host-url']) {
    console.error(
      'Usage: node cli/build-card.mjs --blueprint <bp.json> --assets-dir <dir> --cover <cover.png> --out <dist/slug> --host-url <https://host/slug/index.html> [--pack-version 1.0.0] [--engine-template <engine/dist/index.html>] [--strict-assets]'
    );
    process.exit(1);
  }

  const bpPath = path.resolve(args.blueprint);
  const assetsDir = path.resolve(args['assets-dir']);
  const coverPath = path.resolve(args.cover);
  const outRoot = path.resolve(args.out);
  const hostUrl = args['host-url'];
  const packVersion = args['pack-version'] || '1.0.0';
  const engineTemplatePath = path.resolve(
    args['engine-template'] || path.join(REPO_ROOT, 'engine', 'dist', 'index.html')
  );

  if (!fs.existsSync(engineTemplatePath)) {
    console.error(`Engine template not found at ${engineTemplatePath}. Run "npm run build:engine" first.`);
    process.exit(1);
  }

  const blueprint = JSON.parse(fs.readFileSync(bpPath, 'utf8'));
  const validation = validateBlueprint(blueprint, {
    assetsDir,
    strictAssets: Boolean(args['strict-assets']),
  });
  if (!validation.ok) {
    console.error('Blueprint validation failed:');
    console.error(JSON.stringify(validation, null, 2));
    process.exit(1);
  }

  const slug = blueprint.meta.slug;
  const cardDir = path.join(outRoot, 'card');
  const deployDir = path.join(outRoot, 'remote-deploy');
  fs.mkdirSync(cardDir, { recursive: true });
  fs.mkdirSync(deployDir, { recursive: true });

  // Derive remote base URL from hostUrl (strip trailing filename)
  const hostBaseUrl = hostUrl.replace(/\/[^/]*$/, '');
  const zipFilename = `${slug}-assets.zip`;
  const packUrl = args['pack-url'] || `${hostBaseUrl}/${zipFilename}`;
  const packManifestUrl = `${hostBaseUrl}/pack-manifest.json`;

  // 1. Optional alpha-preserving WebP compression + Pack Part 2: Remote Asset Pack (.zip)
  let packAssetsDir = assetsDir;
  let effectiveAssets = blueprint.assets || {};
  let webpTmpDir = null;
  if (args['optimize-webp']) {
    const staged = stageOptimizedWebpDir(assetsDir);
    packAssetsDir = staged.tmpDir;
    webpTmpDir = staged.tmpDir;
    effectiveAssets = remapAssetPaths(effectiveAssets, staged.renameMap);
  }

  // Copy hero titleBg outside the .zip so the remote download screen renders real art immediately
  let previewBgUrl = undefined;
  const heroRel = effectiveAssets.titleBg || Object.values(effectiveAssets.backgrounds || {})[0];
  if (heroRel) {
    const heroFull = path.join(packAssetsDir, heroRel);
    if (fs.existsSync(heroFull)) {
      const previewDir = path.join(deployDir, 'preview');
      fs.mkdirSync(previewDir, { recursive: true });
      const ext = path.extname(heroFull);
      const previewFile = `title-preview${ext}`;
      fs.copyFileSync(heroFull, path.join(previewDir, previewFile));
      previewBgUrl = `${hostBaseUrl}/preview/${previewFile}`;
    }
  }

  const assetsManifestObj = {
    slug,
    version: packVersion,
    generatedAt: new Date().toISOString(),
    assets: effectiveAssets,
  };
  const zipOutPath = path.join(deployDir, zipFilename);
  const zipMeta = packAssetsToZip({
    assetsDir: packAssetsDir,
    assetsManifestObj,
    outZipPath: zipOutPath,
  });
  if (webpTmpDir) {
    fs.rmSync(webpTmpDir, { recursive: true, force: true });
  }

  const packManifest = {
    schemaVersion: 1,
    slug,
    title: blueprint.meta.title,
    version: packVersion,
    zipFile: zipFilename,
    zipUrl: packUrl,
    totalBytes: zipMeta.totalBytes,
    sha256: zipMeta.sha256,
    fileCount: zipMeta.fileCount,
    assets: effectiveAssets,
    files: zipMeta.files,
  };
  const packManifestPath = path.join(deployDir, 'pack-manifest.json');
  fs.writeFileSync(packManifestPath, JSON.stringify(packManifest, null, 2), 'utf8');

  // 2. Generate [TAG:*] Worldbook
  const worldbook = generateWorldbook(blueprint);

  // 3. Build Hosted Single-File SPA (`remote-deploy/index.html`)
  // Use absolute remote URLs so Tavern Helper `$('body').load(...)` resolves
  // pack-manifest.json and preview art against the remote server, not SillyTavern's origin.
  const gameConfig = buildGameConfig(
    { ...blueprint, assets: effectiveAssets },
    {
      packManifestUrl,
      previewBgUrl,
      worldbookEntries: worldbook.entries,
    }
  );
  const templateHtml = fs.readFileSync(engineTemplatePath, 'utf8');
  const builtHtml = injectConfigIntoHtml(templateHtml, gameConfig);
  const htmlOutPath = path.join(deployDir, 'index.html');
  fs.writeFileSync(htmlOutPath, builtHtml, 'utf8');

  // 4. Build Part 1: Lightweight SillyTavern V3 PNG & JSON Character Card
  const firstMes = generateLoaderShell({
    title: blueprint.meta.title,
    subtitle: blueprint.meta.subtitle || `${blueprint.meta.genre} · Galgame Edition`,
    appUrl: hostUrl,
    packUrl,
  });

  const nowIso = new Date().toISOString();
  const cardData = {
    name: blueprint.meta.title,
    description: '',
    personality: '',
    scenario: '',
    first_mes: firstMes,
    mes_example: '',
    creator_notes: `Converted to Galgame Edition via card-to-galgame.\nHosted App: ${hostUrl}\nAsset Pack: ${packUrl}`,
    system_prompt: '',
    post_history_instructions: '',
    tags: [...new Set([...(blueprint.meta.tags || []), 'Galgame', 'card-to-galgame'])],
    creator: blueprint.meta.creator || 'card-to-galgame',
    character_version: packVersion,
    alternate_greetings: [],
    group_only_greetings: [],
    character_book: worldbook,
    extensions: {
      talkativeness: '0.5',
      fav: false,
      world: worldbook.name,
      depth_prompt: { prompt: '', depth: 4, role: 'system' },
      tavern_helper: { scripts: [], variables: {} },
      card_to_galgame: {
        slug,
        version: packVersion,
        hostUrl,
        packUrl,
        packManifestUrl,
        themePreset: blueprint.themePreset,
        enabledModules: blueprint.enabledModules,
      },
    },
  };

  const cardObj = {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    name: cardData.name,
    description: '',
    personality: '',
    scenario: '',
    first_mes: firstMes,
    mes_example: '',
    creatorcomment: cardData.creator_notes,
    avatar: 'none',
    talkativeness: '0.5',
    fav: false,
    tags: cardData.tags,
    create_date: nowIso,
    data: cardData,
  };

  const cardJsonPath = path.join(cardDir, `${slug}-galgame.json`);
  fs.writeFileSync(cardJsonPath, JSON.stringify(cardObj, null, 2), 'utf8');

  const coverBuf = fs.readFileSync(coverPath);
  const cardPngBuf = embedCardIntoPng(coverBuf, cardObj, { includeV3Chunk: true });
  const cardPngPath = path.join(cardDir, `${slug}-galgame.png`);
  fs.writeFileSync(cardPngPath, cardPngBuf);

  // 4.5 Bundle Companion SillyTavern OpenAI Preset JSON alongside deliverables
  const srcPresetPath = path.resolve(
    args.preset || path.join(REPO_ROOT, 'presets', 'CardToGalgame-Default.json')
  );
  let bundledPresetPath = null;
  if (fs.existsSync(srcPresetPath)) {
    const presetDir = path.join(outRoot, 'preset');
    fs.mkdirSync(presetDir, { recursive: true });
    bundledPresetPath = path.join(presetDir, 'CardToGalgame-Default.json');
    fs.copyFileSync(srcPresetPath, bundledPresetPath);
  }

  // 5. Round-trip verification of generated PNG card
  const roundTripPayloads = extractCardPayloadsFromPng(fs.readFileSync(cardPngPath));
  const roundTripOk =
    Boolean(roundTripPayloads.chara) &&
    Boolean(roundTripPayloads.ccv3) &&
    roundTripPayloads.ccv3.data?.character_book?.entries?.length === worldbook.entries.length;
  if (!roundTripOk) {
    throw new Error('Round-trip verification of built PNG character card failed!');
  }

  const report = {
    ok: true,
    slug,
    packVersion,
    warnings: validation.warnings,
    part1_card: {
      pngPath: cardPngPath,
      jsonPath: cardJsonPath,
      pngBytes: cardPngBuf.length,
      pngSha256: sha256Hex(cardPngBuf),
      worldbookEntries: worldbook.entries.length,
      roundTripVerified: roundTripOk,
    },
    part2_remote_deploy: {
      deployDir,
      appHtmlPath: htmlOutPath,
      appHtmlBytes: Buffer.byteLength(builtHtml, 'utf8'),
      packManifestPath,
      assetZipPath: zipOutPath,
      assetZipBytes: zipMeta.totalBytes,
      assetZipSha256: zipMeta.sha256,
      assetFileCount: zipMeta.fileCount,
      hostUrl,
      packUrl,
    },
    companion_preset: {
      presetPath: bundledPresetPath,
      included: Boolean(bundledPresetPath),
    },
  };

  const reportPath = path.join(outRoot, 'build-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

main();
