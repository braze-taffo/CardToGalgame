import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { unzipSync } from 'fflate';
import {
  writePngChunks,
  embedCardIntoPng,
  extractCardPayloadsFromPng,
  inspectPngTransparency,
} from '../lib/png-codec.mjs';
import { createZipBuffer, sha256Hex } from '../lib/zip-packer.mjs';
import { generateWorldbook } from '../lib/worldbook-generator.mjs';
import { generateLoaderShell } from '../lib/loader-shell.mjs';
import { validateBlueprint } from '../validate-blueprint.mjs';
import { verifyBuiltPackage } from '../verify-package.mjs';

function makeTestPng(width, height, colorType, pixelFn) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bitDepth
  ihdr[9] = colorType; // 2=RGB, 6=RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const bpp = colorType === 6 ? 4 : 3;
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * bpp);
    row[0] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = pixelFn(x, y);
      for (let c = 0; c < bpp; c++) row[1 + x * bpp + c] = px[c];
    }
    rows.push(row);
  }
  const idat = zlib.deflateSync(Buffer.concat(rows));
  return writePngChunks([
    { type: 'IHDR', data: ihdr },
    { type: 'IDAT', data: idat },
    { type: 'IEND', data: Buffer.alloc(0) },
  ]);
}

test('PNG codec round-trips V3 character card payloads cleanly', () => {
  const cover = makeTestPng(16, 16, 2, () => [200, 220, 255]);
  const card = {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: { name: '测试角色', first_mes: 'hello', character_book: { entries: [{ id: 0, keys: ['[TAG:MODE_GAL]'], content: 'ok' }] } },
  };
  const embedded = embedCardIntoPng(cover, card);
  const extracted = extractCardPayloadsFromPng(embedded);
  assert.equal(extracted.chara.data.name, '测试角色');
  assert.equal(extracted.ccv3.data.character_book.entries.length, 1);
});

test('inspectPngTransparency distinguishes true transparent RGBA from opaque RGBA and RGB', () => {
  const transparentSprite = makeTestPng(32, 32, 6, (x, y) => {
    const inCenter = x >= 8 && x < 24 && y >= 8 && y < 32;
    return inCenter ? [255, 200, 210, 255] : [0, 0, 0, 0];
  });
  const opaqueFakeRgba = makeTestPng(32, 32, 6, () => [255, 255, 255, 255]);
  const opaqueRgb = makeTestPng(32, 32, 2, () => [255, 255, 255]);

  const r1 = inspectPngTransparency(transparentSprite);
  const r2 = inspectPngTransparency(opaqueFakeRgba);
  const r3 = inspectPngTransparency(opaqueRgb);

  assert.equal(r1.looksTransparent, true);
  assert.equal(r2.hasAlphaChannel, true);
  assert.equal(r2.looksTransparent, false);
  assert.equal(r3.hasAlphaChannel, false);
  assert.equal(r3.looksTransparent, false);
});

test('ZIP packer outputs standard archive readable by browser fflate.unzipSync', () => {
  const png = makeTestPng(8, 8, 6, () => [100, 180, 255, 128]);
  const zipBuf = createZipBuffer([
    { name: 'assets-manifest.json', data: Buffer.from('{"ok":true}', 'utf8') },
    { name: 'characters/test/smile.png', data: png },
  ]);
  const unpacked = unzipSync(new Uint8Array(zipBuf));
  assert.equal(Buffer.from(unpacked['assets-manifest.json']).toString('utf8'), '{"ok":true}');
  assert.equal(Buffer.from(unpacked['characters/test/smile.png']).equals(png), true);
});

test('worldbook-generator emits only enabled adaptive modules and per-chapter tags', () => {
  const bp = {
    meta: { slug: 'demo', title: '晴空物语', genre: '校园恋爱', tone: '清快明亮' },
    themePreset: 'jp-sky-breeze',
    world: { setting: '海滨小镇学园' },
    storyArc: {
      plotSource: 'user_approved_linear',
      chapters: [{ id: 'ch1', title: '海风初遇', objective: '结识女主' }],
    },
    enabledModules: ['relationship', 'phone'],
    characters: [{ id: 'sora', name: '苍空', expressions: [{ id: 'normal', label: '常态' }] }],
    locations: [{ id: 'rooftop', name: '天台' }],
    opening: { script: ['@bg rooftop', '[narrator]海风拂面。'] },
    assets: { backgrounds: { rooftop: 'backgrounds/rooftop.png' }, sprites: { sora: { normal: 'characters/sora/normal.png' } } },
  };
  const v = validateBlueprint(bp);
  assert.equal(v.ok, true);

  const wb = generateWorldbook(bp);
  const keys = wb.entries.flatMap((e) => e.keys);
  assert.ok(keys.includes('[TAG:SYSTEM_BASE]'));
  assert.ok(keys.includes('[TAG:ROLE_SORA]'));
  assert.ok(keys.includes('[TAG:CHAPTER_CH1]'));
  assert.ok(keys.includes('[TAG:MODE_GAL]'));
  assert.ok(keys.includes('[TAG:MODE_SMS]'));
  assert.ok(keys.includes('[TAG:MODE_SOCIAL]'));
  assert.ok(!keys.includes('[TAG:MODE_PLAN]'));
  assert.ok(!keys.includes('[TAG:MODE_ITEM]'));
});

test('validateBlueprint rejects SVG artwork paths', () => {
  const bp = {
    meta: { slug: 'bad', title: 'Bad', genre: '测试', tone: '轻快' },
    themePreset: 'jp-sky-breeze',
    world: { setting: '测试世界' },
    storyArc: { plotSource: 'fixed_plot', chapters: [{ id: 'c1', title: '第一章', objective: '目标' }] },
    enabledModules: ['relationship'],
    characters: [{ id: 'a', name: 'A', expressions: [{ id: 'normal', label: '常态' }] }],
    locations: [{ id: 'loc1', name: '教室' }],
    opening: { script: ['[narrator]hi'] },
    assets: { backgrounds: { loc1: 'backgrounds/loc1.svg' } },
  };
  const res = validateBlueprint(bp);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('SVG artwork is forbidden')));
});

function buildFixturePackage(tmpRoot, mutate = {}) {
  const bp = {
    meta: { slug: 'verify-demo', title: '海风物语', genre: '校园恋爱', tone: '清快明亮' },
    themePreset: 'jp-sky-breeze',
    protagonist: { name: '主角' },
    world: { setting: '海滨学园' },
    storyArc: {
      plotSource: 'user_approved_linear',
      premise: '海滨小镇的夏日约定。',
      chapters: [
        {
          id: 'ch1',
          title: '第一幕 海风',
          objective: '结识苍空',
          keyEvents: ['教室初遇', '相约天台'],
          advanceCondition: '与苍空建立合作约定',
        },
        {
          id: 'ch2',
          title: '第二幕 星夜',
          objective: '完成天台观测',
          keyEvents: ['修复望远镜', '星空告白'],
          advanceCondition: '完成天台观星夜并进入结局',
        },
      ],
      endings: [
        { id: 'end_true', title: '晴空之约', condition: '苍空好感度 >= 70 且默契 >= 60' },
        { id: 'end_normal', title: '海风日常', condition: '完成第二幕观星活动' },
      ],
    },
    enabledModules: ['relationship', 'phone', 'map'],
    stats: [{ id: 'bond', label: '默契', min: 0, max: 100, initial: 20 }],
    characters: [
      {
        id: 'aoi',
        name: '苍空',
        expressions: [
          { id: 'normal', label: '微笑' },
          { id: 'happy', label: '开心' },
        ],
      },
      {
        id: 'ren',
        name: '莲',
        expressions: [{ id: 'normal', label: '冷静' }],
      },
    ],
    locations: [
      { id: 'classroom', name: '教室', defaultBg: 'classroom', mapX: 30, mapY: 40 },
      { id: 'rooftop', name: '天台', defaultBg: 'rooftop', mapX: 70, mapY: 25 },
    ],
    opening: {
      locationId: 'classroom',
      timeLabel: 'Day 01 · 08:30',
      script: [
        '@bg classroom',
        '@show aoi center normal',
        '[aoi][normal]早安，今天天气真好。',
        '[aoi][happy]我们放学后一起去天台吧！',
      ],
      choices: [
        { id: 'c1', text: '答应她' },
        { id: 'c2', text: '先去问问莲的意见' },
      ],
    },
    initialModuleData: {
      smsThreads: { aoi: [{ sender: 'char', text: '放学别忘啦', time: '15:30' }] },
    },
    assets: {
      titleBg: 'backgrounds/rooftop.png',
      mapImage: 'ui/map.png',
      backgrounds: {
        classroom: 'backgrounds/classroom.png',
        rooftop: 'backgrounds/rooftop.png',
      },
      cgs: {
        starry_promise: 'cgs/starry_promise.png',
      },
      sprites: {
        aoi: {
          normal: 'characters/aoi/normal.png',
          happy: 'characters/aoi/happy.png',
        },
        ren: {
          normal: 'characters/ren/normal.png',
        },
      },
    },
  };

  if (mutate.blueprint) mutate.blueprint(bp);

  const cardDir = path.join(tmpRoot, 'card');
  const deployDir = path.join(tmpRoot, 'remote-deploy');
  fs.mkdirSync(cardDir, { recursive: true });
  fs.mkdirSync(path.join(deployDir, 'preview'), { recursive: true });

  const pngOpaque = makeTestPng(8, 8, 2, () => [180, 215, 250]);
  const pngSprite = makeTestPng(8, 8, 6, (x, y) => (x > 1 && y > 1 ? [255, 220, 230, 255] : [0, 0, 0, 0]));

  const zipEntries = [
    { name: 'assets-manifest.json', data: Buffer.from(JSON.stringify({ slug: bp.meta.slug, assets: bp.assets }), 'utf8') },
    { name: 'backgrounds/classroom.png', data: pngOpaque },
    { name: 'backgrounds/rooftop.png', data: pngOpaque },
    { name: 'cgs/starry_promise.png', data: pngOpaque },
    { name: 'ui/map.png', data: pngOpaque },
    { name: 'characters/aoi/normal.png', data: pngSprite },
    { name: 'characters/aoi/happy.png', data: pngSprite },
    { name: 'characters/ren/normal.png', data: pngSprite },
  ].filter((e) => !(mutate.omitZipFiles || []).includes(e.name));

  const zipBuf = createZipBuffer(zipEntries);
  const zipName = `${bp.meta.slug}-assets.zip`;
  fs.writeFileSync(path.join(deployDir, zipName), zipBuf);
  fs.writeFileSync(path.join(deployDir, 'preview', 'title-preview.png'), pngOpaque);

  const manifest = {
    schemaVersion: 1,
    slug: bp.meta.slug,
    title: bp.meta.title,
    version: '1.0.0',
    zipFile: zipName,
    zipUrl: `http://127.0.0.1:4173/${zipName}`,
    totalBytes: zipBuf.length,
    sha256: sha256Hex(zipBuf),
    fileCount: zipEntries.length,
    assets: bp.assets,
    files: zipEntries.map((e) => ({ path: e.name, bytes: e.data.length, sha256: sha256Hex(e.data) })),
  };
  fs.writeFileSync(path.join(deployDir, 'pack-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  const wb = generateWorldbook(bp);
  if (mutate.worldbook) mutate.worldbook(wb);

  const gameConfig = {
    schemaVersion: 1,
    slug: bp.meta.slug,
    meta: bp.meta,
    themePreset: bp.themePreset,
    protagonist: bp.protagonist,
    world: bp.world,
    storyArc: bp.storyArc,
    enabledModules: bp.enabledModules,
    stats: bp.stats,
    characters: bp.characters,
    locations: bp.locations,
    opening: bp.opening,
    initialModuleData: bp.initialModuleData,
    assets: bp.assets,
    packManifestUrl: 'http://127.0.0.1:4173/pack-manifest.json',
    previewBgUrl: 'http://127.0.0.1:4173/preview/title-preview.png',
    worldbookEntries: wb.entries.map((e) => ({
      keys: e.keys,
      comment: e.comment,
      content: e.content,
      order: e.insertion_order,
    })),
  };

  const htmlRuntimeStub = `// TavernHelper chat_history should_scan custom_api [TAG:MODE_COMPRESS] responseFixerEnabled TRUNCATED_JSON sillytavern-default getPreset replacePreset Galgame 防掉格式`;
  const html = `<!doctype html><html><head><script>window.__CARDTOGAME_CONFIG__ = ${JSON.stringify(gameConfig).replace(/<\//g, '<\\/')};</script><script>${mutate.omitRuntimeHooks ? '' : htmlRuntimeStub}</script></head><body></body></html>`;
  fs.writeFileSync(path.join(deployDir, 'index.html'), html, 'utf8');

  if (!mutate.omitPreset) {
    const presetDir = path.join(tmpRoot, 'preset');
    fs.mkdirSync(presetDir, { recursive: true });
    const repoPreset = fileURLToPath(new URL('../../presets/CardToGalgame-Default.json', import.meta.url));
    fs.copyFileSync(repoPreset, path.join(presetDir, 'CardToGalgame-Default.json'));
  }

  const firstMes = generateLoaderShell({
    title: bp.meta.title,
    subtitle: 'Galgame',
    appUrl: 'http://127.0.0.1:4173/index.html',
    packUrl: manifest.zipUrl,
  });
  const cardObj = {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    name: bp.meta.title,
    first_mes: firstMes,
    data: {
      name: bp.meta.title,
      first_mes: firstMes,
      character_book: wb,
    },
  };
  const cardPng = embedCardIntoPng(pngOpaque, cardObj, { includeV3Chunk: true });
  fs.writeFileSync(path.join(cardDir, `${bp.meta.slug}-galgame.png`), cardPng);
}

test('verifyBuiltPackage passes when all characters, scenes, CGs, chapters and endings are triggerable', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctg-verify-ok-'));
  try {
    buildFixturePackage(tmpDir);
    const report = verifyBuiltPackage(tmpDir);
    assert.equal(report.ok, true, JSON.stringify(report.errors));
    assert.equal(report.summary.characters.passed, 2);
    assert.equal(report.summary.scenes.passed, 2);
    assert.equal(report.summary.cgs.passed, 1);
    assert.equal(report.summary.chapters.passed, 2);
    assert.equal(report.summary.endings.passed, 2);
    assert.equal(report.summary.openingDryRun.passed, true);
    assert.equal(report.summary.storySimulation.passed, true);
    assert.equal(report.summary.gameplay.passed, true);
    assert.equal(report.summary.pacing.passed, true);
    assert.equal(report.summary.sillyTavernAi.passed, true);
    assert.equal(report.summary.preset.passed, true);
    assert.ok(report.routeMapMarkdown.includes('```mermaid'));
    assert.ok(report.routeMapMarkdown.includes('flowchart TD'));
    assert.ok(report.routeMapMarkdown.includes('苍空'));
    assert.ok(report.routeMapMarkdown.includes('莲'));
    assert.ok(report.routeMapMarkdown.includes('晴空之约'));
    assert.ok(report.routeMapMarkdown.includes('开放交互循环'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('verifyBuiltPackage catches missing character sprite, disabled scene/chapter triggers, and broken opening DSL', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctg-verify-fail-'));
  try {
    buildFixturePackage(tmpDir, {
      omitZipFiles: ['characters/ren/normal.png'],
      blueprint: (bp) => {
        bp.opening.script.push('[ghost][normal]幽灵台词');
        bp.opening.choices = [];
      },
      worldbook: (wb) => {
        const ch2 = wb.entries.find((e) => e.keys.includes('[TAG:CHAPTER_CH2]'));
        if (ch2) ch2.enabled = false;
      },
    });
    const report = verifyBuiltPackage(tmpDir);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some((e) => e.includes('characters/ren/normal.png')));
    assert.ok(report.errors.some((e) => e.includes('unknown character "ghost"')));
    assert.ok(report.errors.some((e) => e.includes('opening.choices is empty')));
    assert.ok(report.errors.some((e) => e.includes('[TAG:CHAPTER_CH2]')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('verifyBuiltPackage catches impossible difficulty, missing chapter advanceCondition, missing preset, and missing AI hooks', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctg-verify-gp-fail-'));
  try {
    buildFixturePackage(tmpDir, {
      omitPreset: true,
      omitRuntimeHooks: true,
      blueprint: (bp) => {
        bp.storyArc.chapters[0].advanceCondition = '';
        bp.storyArc.endings[0].condition = '苍空好感度 >= 150 且默契 >= 200';
      },
    });
    const report = verifyBuiltPackage(tmpDir);
    assert.equal(report.ok, false);
    assert.equal(report.summary.gameplay.passed, false);
    assert.equal(report.summary.pacing.passed, false);
    assert.equal(report.summary.sillyTavernAi.passed, false);
    assert.equal(report.summary.preset.passed, false);
    assert.ok(report.errors.some((e) => e.includes('Impossible difficulty')));
    assert.ok(report.errors.some((e) => e.includes('missing a concrete advanceCondition')));
    assert.ok(report.errors.some((e) => e.includes('Missing companion SillyTavern preset')));
    assert.ok(report.errors.some((e) => e.includes('missing SillyTavern AI-progression runtime hooks')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('verifyBuiltPackage catches orphan unused assets inside ZIP and empty junk worldbook entries', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctg-verify-orphan-'));
  try {
    buildFixturePackage(tmpDir, {
      worldbook: (wb) => {
        wb.entries.push({
          id: 999,
          comment: '=== 旧卡无用分隔项 ===',
          keys: [],
          content: '',
          enabled: false,
          insertion_order: 999,
        });
      },
    });
    // Append an unreferenced orphan PNG into the ZIP and re-sync manifest
    const zipPath = path.join(tmpDir, 'remote-deploy', 'verify-demo-assets.zip');
    const manifestPath = path.join(tmpDir, 'remote-deploy', 'pack-manifest.json');
    const unpacked = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    const entries = Object.entries(unpacked).map(([name, u8]) => ({ name, data: Buffer.from(u8) }));
    const orphanPng = makeTestPng(8, 8, 2, () => [120, 120, 120]);
    entries.push({ name: 'backgrounds/unused_dead_bg.png', data: orphanPng });
    const newZip = createZipBuffer(entries);
    fs.writeFileSync(zipPath, newZip);
    const mf = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    mf.totalBytes = newZip.length;
    mf.sha256 = sha256Hex(newZip);
    mf.fileCount = entries.length;
    mf.files.push({ path: 'backgrounds/unused_dead_bg.png', bytes: orphanPng.length, sha256: sha256Hex(orphanPng) });
    fs.writeFileSync(manifestPath, JSON.stringify(mf, null, 2), 'utf8');

    const report = verifyBuiltPackage(tmpDir);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some((e) => e.includes('Orphan/unreferenced asset files')));
    assert.ok(report.errors.some((e) => e.includes('disabled, empty, or keyless junk entries')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
