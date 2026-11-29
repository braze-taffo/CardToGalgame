#!/usr/bin/env node
/**
 * Post-Build Static Verification CLI (Zero-SillyTavern)
 *
 * Inspects the built two-part deliverable in `dist/<slug>/`:
 *   - Part 1: `card/<slug>-galgame.png` (embedded V2 `chara` + V3 `ccv3` worldbook & loader)
 *   - Part 2: `remote-deploy/index.html`, `pack-manifest.json`, `<slug>-assets.zip`, `preview/*`
 *
 * Deterministically verifies WITHOUT launching SillyTavern:
 *   1. Cross-artifact integrity (PNG chunks, HTML embedded GameConfig, ZIP SHA-256 & entries, worldbook parity)
 *   2. Every declared character & expression is triggerable ([TAG:ROLE_*], sprite/avatar assets in ZIP, DSL stage mount)
 *   3. Every declared scene/location, background & CG is triggerable ([TAG:SYSTEM_BASE], BG/CG assets in ZIP, map pins, DSL stage mount)
 *   4. Story flow can run end-to-end (opening script DSL playback, non-empty choices, every chapter [TAG:CHAPTER_*] + state transitions,
 *      every ending state reachability, all core & enabled module [TAG:MODE_*] entries, initial module data referential integrity)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { extractCardPayloadsFromPng } from './lib/png-codec.mjs';
import { sha256Hex } from './lib/zip-packer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const VALID_POS = new Set(['left', 'center', 'right']);
const VALID_FX = new Set(['jump', 'shake', 'blush', 'flash']);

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

/**
 * Mirrors `engine/src/parser/gal-script-parser.ts` so static checks validate
 * the exact same DSL grammar that runs in the browser.
 */
export function parseGalScriptStatic(lines) {
  const parsed = [];
  for (const rawLine of lines || []) {
    const line = String(rawLine ?? '').trim();
    if (!line) continue;

    if (line.startsWith('@bg ')) {
      const parts = line.split(/\s+/);
      if (parts[1]) parsed.push({ kind: 'bg', bgId: parts[1], raw: line });
      continue;
    }
    if (line.startsWith('@cg ')) {
      const target = line.slice(4).trim();
      parsed.push({ kind: 'cg', cgId: target === 'off' || target === 'none' ? null : target, raw: line });
      continue;
    }
    if (line.startsWith('@bgm ')) {
      const target = line.slice(5).trim();
      parsed.push({
        kind: 'bgm',
        bgmId: target === 'stop' || target === 'off' || target === 'none' ? null : target,
        raw: line,
      });
      continue;
    }
    if (line.startsWith('@sfx ')) {
      const target = line.slice(5).trim();
      if (target) parsed.push({ kind: 'sfx', sfxId: target, raw: line });
      continue;
    }
    if (line.startsWith('@show ')) {
      const [, charId, pos, exprId] = line.split(/\s+/);
      if (charId) {
        parsed.push({
          kind: 'show',
          charId,
          position: VALID_POS.has(pos) ? pos : 'center',
          rawPos: pos,
          exprId: exprId || 'normal',
          raw: line,
        });
      }
      continue;
    }
    if (line.startsWith('@move ')) {
      const [, charId, pos, exprId] = line.split(/\s+/);
      if (charId) {
        parsed.push({
          kind: 'move',
          charId,
          position: VALID_POS.has(pos) ? pos : 'center',
          rawPos: pos,
          exprId: exprId || undefined,
          raw: line,
        });
      }
      continue;
    }
    if (line.startsWith('@hide ')) {
      const [, charId] = line.split(/\s+/);
      if (charId) parsed.push({ kind: 'hide', charId, raw: line });
      continue;
    }

    const narratorMatch = line.match(/^\[narrator\](.*)$/i);
    if (narratorMatch) {
      parsed.push({ kind: 'narrator', text: narratorMatch[1].trim(), raw: line });
      continue;
    }

    const npcMatch = line.match(/^\[([^\]|]+)\|([^\]]+)\](?:\[([^\]]+)\])?(.*)$/);
    if (npcMatch) {
      parsed.push({
        kind: 'npc',
        npcId: npcMatch[1].trim(),
        displayName: npcMatch[2].trim(),
        fx: VALID_FX.has(npcMatch[3]?.trim()) ? npcMatch[3].trim() : undefined,
        text: npcMatch[4].trim(),
        raw: line,
      });
      continue;
    }

    const dlgMatch = line.match(/^\[([^\]]+)\]\[([^\]]+)\](?:\[([^\]]+)\])?(.*)$/);
    if (dlgMatch) {
      parsed.push({
        kind: 'dialogue',
        charId: dlgMatch[1].trim(),
        exprId: dlgMatch[2].trim(),
        fx: VALID_FX.has(dlgMatch[3]?.trim()) ? dlgMatch[3].trim() : undefined,
        rawFx: dlgMatch[3]?.trim(),
        text: dlgMatch[4].trim(),
        raw: line,
      });
      continue;
    }

    parsed.push({ kind: 'narrator', text: line, raw: line, implicit: true });
  }
  return parsed;
}

function isDisplayable(line) {
  return Boolean(line && (line.kind === 'dialogue' || line.kind === 'npc' || line.kind === 'narrator'));
}

function findNextDisplayableIndex(lines, fromIdx) {
  for (let i = fromIdx + 1; i < lines.length; i++) {
    if (isDisplayable(lines[i])) return i;
  }
  return lines.length;
}

function computeStageAtStatic(lines, upToIndex, initialBg, initialCg, initialSprites) {
  let bgId = initialBg;
  let cgId = initialCg;
  const sprites = {};
  for (const [k, v] of Object.entries(initialSprites || {})) {
    sprites[k] = { ...v };
  }
  const limit = Math.min(upToIndex, lines.length - 1);
  for (let i = 0; i <= limit; i++) {
    const line = lines[i];
    if (!line) continue;
    if (line.kind === 'bg') {
      bgId = line.bgId;
    } else if (line.kind === 'cg') {
      cgId = line.cgId;
    } else if (line.kind === 'show') {
      sprites[line.charId] = { charId: line.charId, position: line.position, exprId: line.exprId };
    } else if (line.kind === 'move') {
      const prev = sprites[line.charId];
      sprites[line.charId] = {
        charId: line.charId,
        position: line.position,
        exprId: line.exprId || prev?.exprId || 'normal',
      };
    } else if (line.kind === 'hide') {
      delete sprites[line.charId];
    } else if (line.kind === 'dialogue') {
      const prev = sprites[line.charId];
      sprites[line.charId] = prev
        ? { ...prev, exprId: line.exprId || prev.exprId }
        : { charId: line.charId, position: 'center', exprId: line.exprId || 'normal' };
    }
  }
  return { bgId, cgId, sprites };
}

function applyStateDeltaStatic(config, state, delta) {
  if (!delta) return state;
  const nextStats = { ...state.stats };
  if (delta.stats) {
    for (const [k, v] of Object.entries(delta.stats)) {
      if (typeof v !== 'number') continue;
      const def = (config.stats || []).find((s) => s.id === k);
      const raw = (nextStats[k] ?? def?.initial ?? 0) + v;
      const min = def?.min ?? -999999;
      const max = def?.max ?? 999999;
      nextStats[k] = Math.max(min, Math.min(max, raw));
    }
  }
  const nextAffection = { ...state.affection };
  if (delta.affection) {
    for (const [k, v] of Object.entries(delta.affection)) {
      if (typeof v !== 'number') continue;
      nextAffection[k] = Math.max(0, Math.min(100, (nextAffection[k] ?? 20) + v));
    }
  }
  const nextFlags = delta.flags_set?.length
    ? Array.from(new Set([...state.flags, ...delta.flags_set]))
    : state.flags;

  return {
    ...state,
    locationId: delta.location_id || state.locationId,
    timeLabel: delta.time_label || state.timeLabel,
    chapterId: delta.chapter_id || state.chapterId,
    endingId: delta.ending_id || state.endingId,
    stats: nextStats,
    affection: nextAffection,
    flags: nextFlags,
  };
}

function normalizeRelPath(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

/**
 * Extract `window.__CARDTOGAME_CONFIG__ = {...};` from built single-file `index.html`.
 */
export function extractGameConfigFromHtml(htmlText) {
  const marker = 'window.__CARDTOGAME_CONFIG__ = ';
  const start = htmlText.indexOf(marker);
  if (start === -1) {
    throw new Error('window.__CARDTOGAME_CONFIG__ not found in remote-deploy/index.html');
  }
  const jsonStart = start + marker.length;
  const endScript = htmlText.indexOf(';</script>', jsonStart);
  if (endScript === -1) {
    throw new Error('Could not locate closing ";</script>" for window.__CARDTOGAME_CONFIG__');
  }
  const raw = htmlText.slice(jsonStart, endScript).replace(/<\\\//g, '</');
  return JSON.parse(raw);
}

/**
 * Simulate SillyTavern Worldbook keyword activation (`case_sensitive: false`).
 */
function matchWorldbookTag(entries, tag) {
  const needle = String(tag).toLowerCase();
  return (entries || []).filter(
    (e) =>
      e.enabled !== false &&
      Array.isArray(e.keys) &&
      e.keys.some((k) => String(k).toLowerCase() === needle)
  );
}

function collectAssetPaths(node, out = new Set()) {
  if (typeof node === 'string') {
    const clean = normalizeRelPath(node);
    if (clean) out.add(clean);
    return out;
  }
  if (Array.isArray(node)) {
    for (const v of node) collectAssetPaths(v, out);
    return out;
  }
  if (node && typeof node === 'object') {
    for (const v of Object.values(node)) collectAssetPaths(v, out);
  }
  return out;
}

function collectSvgPaths(node, prefix = '', out = []) {
  if (typeof node === 'string') {
    if (path.extname(node).toLowerCase() === '.svg') out.push(`${prefix}: ${node}`);
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((v, i) => collectSvgPaths(v, `${prefix}[${i}]`, out));
    return out;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      collectSvgPaths(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

function sanitizeMermaidLabel(text, maxLen = 44) {
  const clean = String(text ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/>=/g, '≥')
    .replace(/<=/g, '≤')
    .replace(/"/g, "'")
    .replace(/[<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function safeNodeId(prefix, rawId, idx) {
  const clean = String(rawId || idx).replace(/[^a-zA-Z0-9_]/g, '_');
  return `${prefix}_${clean}_${idx}`;
}

/**
 * Generates a readable Markdown document containing a Mermaid `flowchart TD`
 * showing:
 *   - Opening & initial player choices
 *   - Linear chapter progression (or approximate sandbox milestone loop for open-ended cards)
 *   - Character lines (each character's entry, role/expressions, affinity & linked chapters/endings)
 *   - Triggerable scenes/locations & adaptive exploration hubs
 *   - Ending branches & unlock conditions
 */
export function generateStoryRouteMarkdown(gameConfig, report) {
  const title = gameConfig.meta?.title || gameConfig.slug || 'Galgame';
  const plotSource = gameConfig.storyArc?.plotSource || 'user_approved_linear';
  const isOpenStyle =
    plotSource !== 'fixed_plot' ||
    (gameConfig.enabledModules || []).some((m) => ['map', 'schedule', 'phone'].includes(m));

  const characters = gameConfig.characters || [];
  const locations = gameConfig.locations || [];
  const chapters = gameConfig.storyArc?.chapters || [];
  const endings = gameConfig.storyArc?.endings || [];
  const opening = gameConfig.opening || {};
  const enabledModules = gameConfig.enabledModules || [];

  const mermaidLines = ['flowchart TD'];

  // 1. Opening entry & choices
  const openLoc = locations.find((l) => l.id === opening.locationId) || locations[0];
  const openLabel = `开场：${sanitizeMermaidLabel(opening.sceneTitle || '序幕', 20)}${
    openLoc ? ` (${sanitizeMermaidLabel(openLoc.name, 12)})` : ''
  }`;
  mermaidLines.push(`  START(["${openLabel}"])`);

  const openingChoices = (opening.choices || []).slice(0, 4);
  const firstChapterId = chapters.length > 0 ? safeNodeId('CH', chapters[0].id, 0) : null;

  if (openingChoices.length > 0 && firstChapterId) {
    openingChoices.forEach((c, idx) => {
      const cid = `OPEN_C_${idx}`;
      mermaidLines.push(`  ${cid}["开场选项 ${idx + 1}: ${sanitizeMermaidLabel(c.text, 24)}"]`);
      mermaidLines.push(`  START --> ${cid}`);
      mermaidLines.push(`  ${cid} --> ${firstChapterId}`);
    });
  } else if (firstChapterId) {
    mermaidLines.push(`  START --> ${firstChapterId}`);
  }

  // 2. Main Story Spine / Approximate Open-Ended Chapters
  mermaidLines.push('');
  mermaidLines.push(
    `  subgraph STORY["${isOpenStyle ? '主线推进与开放探索概览' : '主线剧情章节流'}"]`
  );
  const chapterNodeIds = [];
  chapters.forEach((ch, idx) => {
    const nid = safeNodeId('CH', ch.id, idx);
    chapterNodeIds.push(nid);
    const label = `第${idx + 1}幕 ${sanitizeMermaidLabel(ch.title, 18)} | 目标: ${sanitizeMermaidLabel(
      ch.objective,
      20
    )}`;
    mermaidLines.push(`    ${nid}["${label}"]`);
    if (idx > 0) {
      const prev = chapterNodeIds[idx - 1];
      const prevCh = chapters[idx - 1];
      const cond = prevCh?.advanceCondition
        ? `|"${sanitizeMermaidLabel(prevCh.advanceCondition, 18)}"|`
        : '';
      mermaidLines.push(`    ${prev} -->${cond} ${nid}`);
    }
  });
  if (isOpenStyle && chapterNodeIds.length > 0) {
    const hubModules = enabledModules.length ? enabledModules.join(' / ') : '自由对话';
    mermaidLines.push(
      `    OPEN_HUB{{"开放交互循环: ${sanitizeMermaidLabel(hubModules, 30)}"}}`
    );
    mermaidLines.push(`    ${chapterNodeIds[0]} <-.->|"自由探索/支线互动"| OPEN_HUB`);
    if (chapterNodeIds.length > 1) {
      mermaidLines.push(
        `    OPEN_HUB -.->|"好感与关键事件累计"| ${chapterNodeIds[chapterNodeIds.length - 1]}`
      );
    }
  }
  mermaidLines.push('  end');

  // 3. Character Routes (角色线)
  mermaidLines.push('');
  mermaidLines.push('  subgraph CHARS["角色线 (Character Routes)"]');
  const charNodeIds = [];
  characters.forEach((ch, idx) => {
    const nid = safeNodeId('CHAR', ch.id, idx);
    charNodeIds.push({ nid, char: ch });
    const exprCount = (ch.expressions || []).length;
    const initAff = ch.initialAffection ?? 20;
    const roleHint = ch.title || ch.role || '主要角色';
    const label = `${sanitizeMermaidLabel(ch.name, 14)} (${sanitizeMermaidLabel(
      roleHint,
      14
    )}) | 初始好感 ${initAff} · ${exprCount}套表情`;
    mermaidLines.push(`    ${nid}["${label}"]`);
  });
  mermaidLines.push('  end');

  // Connect characters to chapters/hub & matching endings
  charNodeIds.forEach(({ nid, char }) => {
    const mentionedChapters = chapterNodeIds.filter((_, idx) => {
      const ch = chapters[idx];
      const blob = `${ch.title || ''} ${ch.objective || ''} ${ch.summary || ''} ${(ch.keyEvents || []).join(' ')}`;
      return blob.includes(char.name) || blob.toLowerCase().includes(String(char.id).toLowerCase());
    });
    if (mentionedChapters.length > 0) {
      mentionedChapters.forEach((chNid) => {
        mermaidLines.push(`  ${nid} -.->|"剧情交汇"| ${chNid}`);
      });
    } else if (chapterNodeIds.length > 0) {
      mermaidLines.push(`  ${nid} -.->|"全程可互动"| ${chapterNodeIds[0]}`);
    }
    if (isOpenStyle && chapterNodeIds.length > 0) {
      mermaidLines.push(`  ${nid} -.->|"好感/支线"| OPEN_HUB`);
    }
  });

  // 4. Triggerable Scenes / Locations (可触发场景)
  mermaidLines.push('');
  mermaidLines.push('  subgraph SCENES["可触发场景 (Scenes)"]');
  locations.forEach((loc, idx) => {
    const nid = safeNodeId('LOC', loc.id, idx);
    const bgId = loc.defaultBg || loc.id;
    mermaidLines.push(
      `    ${nid}["${sanitizeMermaidLabel(loc.name, 16)} (@bg ${sanitizeMermaidLabel(bgId, 16)})"]`
    );
    if (isOpenStyle && chapterNodeIds.length > 0) {
      mermaidLines.push(`    OPEN_HUB -.-> ${nid}`);
    } else if (chapterNodeIds.length > 0) {
      const targetCh = chapterNodeIds[idx % chapterNodeIds.length];
      mermaidLines.push(`    ${targetCh} -.-> ${nid}`);
    }
  });
  mermaidLines.push('  end');

  // 5. Endings (结局分支)
  mermaidLines.push('');
  mermaidLines.push('  subgraph ENDINGS["结局分支 (Endings)"]');
  const lastChapterNid = chapterNodeIds[chapterNodeIds.length - 1] || 'START';
  if (endings.length > 0) {
    endings.forEach((ed, idx) => {
      const nid = safeNodeId('END', ed.id, idx);
      mermaidLines.push(
        `    ${nid}(["结局: ${sanitizeMermaidLabel(ed.title, 20)} | ${sanitizeMermaidLabel(ed.condition, 24)}"])`
      );
      mermaidLines.push(`    ${lastChapterNid} --> ${nid}`);
      // Link character lines if ending mentions character name or if single-heroine card
      charNodeIds.forEach(({ nid: charNid, char }) => {
        const edBlob = `${ed.title || ''} ${ed.condition || ''} ${ed.description || ''}`;
        if (
          characters.length === 1 ||
          edBlob.includes(char.name) ||
          edBlob.toLowerCase().includes(String(char.id).toLowerCase())
        ) {
          mermaidLines.push(`    ${charNid} -.->|"羁绊分支"| ${nid}`);
        }
      });
    });
  } else {
    mermaidLines.push(`    END_OPEN(["开放式终幕 / 自由延展结局"])`);
    mermaidLines.push(`    ${lastChapterNid} --> END_OPEN`);
  }
  mermaidLines.push('  end');

  const statusText = report.ok ? '✅ 静态验收通过（0 Errors）' : `❌ 静态验收发现 ${report.errors.length} 项错误`;
  const charRows = characters.map((c) => {
    const det = report.summary.characters.details.find((d) => d.id === c.id);
    const exprs = (c.expressions || []).map((e) => `\`${e.id}\``).join(', ');
    return `| \`${c.id}\` | ${c.name} | ${c.title || c.role || '-'} | ${c.initialAffection ?? 20} | ${exprs} | ${
      det?.ok ? '✅ 可触发' : '❌ 异常'
    } |`;
  });
  const sceneRows = locations.map((l) => {
    const det = report.summary.scenes.details.find((d) => d.id === l.id);
    return `| \`${l.id}\` | ${l.name} | \`${l.defaultBg || l.id}\` | ${det?.ok ? '✅ 可触发' : '❌ 异常'} |`;
  });
  const chapterRows = chapters.map((ch, idx) => {
    const det = report.summary.chapters.details.find((d) => d.id === ch.id);
    return `| 第 ${idx + 1} 幕 | \`${ch.id}\` | ${ch.title} | ${ch.objective} | ${
      det?.ok ? '✅ 可触发' : '❌ 异常'
    } |`;
  });
  const endingRows = endings.map((ed) => {
    const det = report.summary.endings.details.find((d) => d.id === ed.id);
    return `| \`${ed.id}\` | ${ed.title} | ${ed.condition} | ${det?.ok ? '✅ 可达' : '❌ 异常'} |`;
  });

  const gp = report.summary.gameplay;
  const pc = report.summary.pacing;
  const st = report.summary.sillyTavernAi;
  const pr = report.summary.preset;

  const md = [
    `# ${title} — 角色线、游戏性与剧情静态检查总览`,
    '',
    `- **静态检查结果**：${statusText}`,
    `- **剧情模式**：\`${plotSource}\`${isOpenStyle ? '（含开放交互/支线探索概览）' : ''}`,
    `- **核验统计**：角色 \`${report.summary.characters.passed}/${report.summary.characters.total}\` · 场景 \`${report.summary.scenes.passed}/${report.summary.scenes.total}\` · 章节 \`${report.summary.chapters.passed}/${report.summary.chapters.total}\` · 结局 \`${report.summary.endings.passed}/${report.summary.endings.total}\` · 开场试跑 \`${report.summary.openingDryRun.stepsExecuted} 步 / ${report.summary.openingDryRun.choicesCount} 选项\``,
    '',
    '## 游戏性、节奏、酒馆 AI 推进与预设核验',
    '',
    '| 检查维度 | 结果 | 摘要 |',
    '| :--- | :---: | :--- |',
    `| 游戏性与难度平衡 | ${gp?.passed ? '✅ 通过' : '❌ 异常'} | 数值 ${gp?.statsChecked ?? 0} 项 · 阈值检验 ${gp?.thresholdsChecked ?? 0} 项 · 开场差异选项 ${gp?.uniqueOpeningChoices ?? 0} 个 |`,
    `| 流程节奏（防拖沓） | ${pc?.passed ? '✅ 通过' : '❌ 异常'} | 开场 ${pc?.openingDisplayableLines ?? 0} 行 · 非终章推进条件 ${pc?.chaptersWithAdvanceCondition ?? 0}/${pc?.nonFinalChapters ?? 0} · 防拖沓指令 ${pc?.antiDragPromptPresent ? '已写入' : '缺失'} |`,
    `| 酒馆 AI 推进就绪度 | ${st?.passed ? '✅ 通过' : '❌ 异常'} | 预估单轮世界书 ~${st?.estimatedPeakTokens ?? 0} / ${st?.tokenBudget ?? 0} tokens · 隔离/双阶段注入/3级路由 ${st?.runtimeHooksReady ? '就绪' : '缺失'} |`,
    `| 配套预设存在与完整 | ${pr?.passed ? '✅ 通过' : '❌ 异常'} | 预设文件 ${pr?.presetFile ? `\`${path.basename(pr.presetFile)}\`` : '缺失'} · 内置防掉格式注入 ${pr?.runtimeGuardHooksReady ? '就绪' : '缺失'} |`,
    '',
    '## 角色线与主线流程图',
    '',
    '```mermaid',
    ...mermaidLines,
    '```',
    '',
    '## 角色触发清单',
    '',
    '| 角色 ID | 名称 | 定位 | 初始好感 | 立绘表情 | 状态 |',
    '| :--- | :--- | :--- | :---: | :--- | :---: |',
    ...(charRows.length ? charRows : ['| - | 无 | - | - | - | - |']),
    '',
    '## 场景触发清单',
    '',
    '| 场景 ID | 场景名称 | 绑定背景 | 状态 |',
    '| :--- | :--- | :--- | :---: |',
    ...(sceneRows.length ? sceneRows : ['| - | 无 | - | - |']),
    '',
    '## 章节与结局路线',
    '',
    '| 序号 | 章节 ID | 标题 | 核心目标 | 状态 |',
    '| :---: | :--- | :--- | :--- | :---: |',
    ...(chapterRows.length ? chapterRows : ['| - | - | 无 | - | - |']),
    '',
    ...(endingRows.length
      ? [
          '| 结局 ID | 结局标题 | 达成条件 | 状态 |',
          '| :--- | :--- | :--- | :---: |',
          ...endingRows,
          '',
        ]
      : ['> 当前未声明固定结局列表，将以开放式自由延展结局推进。', '']),
  ].join('\n');

  return {
    markdown: md,
    mermaid: mermaidLines.join('\n'),
  };
}

/**
 * Run complete post-build static verification on `dist/<slug>/`.
 * Does NOT require SillyTavern or a running browser.
 */
export function verifyBuiltPackage(distDir, options = {}) {
  const root = path.resolve(distDir);
  const errors = [];
  const warnings = [];

  const cardDir = path.join(root, 'card');
  const deployDir = path.join(root, 'remote-deploy');
  const htmlPath = path.join(deployDir, 'index.html');
  const manifestPath = path.join(deployDir, 'pack-manifest.json');

  const summary = {
    distDir: root,
    slug: null,
    characters: { total: 0, passed: 0, details: [] },
    scenes: { total: 0, passed: 0, details: [] },
    backgrounds: { total: 0, passed: 0 },
    cgs: { total: 0, passed: 0 },
    chapters: { total: 0, passed: 0, details: [] },
    endings: { total: 0, passed: 0, details: [] },
    modes: { required: [], matched: [] },
    openingDryRun: { totalLines: 0, displayableLines: 0, stepsExecuted: 0, choicesCount: 0, passed: false },
    storySimulation: { turnsSimulated: 0, chaptersVisited: [], endingsTested: [], passed: false },
    gameplay: { statsChecked: 0, thresholdsChecked: 0, uniqueOpeningChoices: 0, passed: false },
    pacing: {
      openingDisplayableLines: 0,
      nonFinalChapters: 0,
      chaptersWithAdvanceCondition: 0,
      antiDragPromptPresent: false,
      passed: false,
    },
    sillyTavernAi: {
      estimatedPeakTokens: 0,
      tokenBudget: 0,
      scanDepth: 0,
      runtimeHooksReady: false,
      modeGalSchemaReady: false,
      passed: false,
    },
    preset: {
      presetFile: null,
      hasMainPrompt: false,
      hasWorldInfoMarkers: false,
      hasChatHistoryMarker: false,
      hasFormatGuardPrompt: false,
      runtimeGuardHooksReady: false,
      passed: false,
    },
  };

  // --- 1. Locate & parse built artifacts ---
  if (!fs.existsSync(htmlPath)) errors.push(`Missing Part 2 SPA: ${htmlPath}`);
  if (!fs.existsSync(manifestPath)) errors.push(`Missing Part 2 manifest: ${manifestPath}`);
  if (!fs.existsSync(cardDir)) errors.push(`Missing Part 1 card directory: ${cardDir}`);

  if (errors.length > 0) {
    return { ok: false, errors, warnings, summary };
  }

  const htmlText = fs.readFileSync(htmlPath, 'utf8');
  let gameConfig;
  try {
    gameConfig = extractGameConfigFromHtml(htmlText);
  } catch (err) {
    errors.push(`Failed to parse GameConfig from index.html: ${err.message}`);
    return { ok: false, errors, warnings, summary };
  }

  const slug = gameConfig.slug || gameConfig.meta?.slug;
  summary.slug = slug;
  if (!slug) errors.push('GameConfig is missing slug');

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    errors.push(`Failed to parse pack-manifest.json: ${err.message}`);
    return { ok: false, errors, warnings, summary };
  }

  // Locate Part 1 PNG card
  const expectedPngPath = path.join(cardDir, `${slug}-galgame.png`);
  const pngPath = fs.existsSync(expectedPngPath)
    ? expectedPngPath
    : fs
        .readdirSync(cardDir)
        .filter((f) => f.endsWith('.png'))
        .map((f) => path.join(cardDir, f))[0];

  if (!pngPath || !fs.existsSync(pngPath)) {
    errors.push(`Missing Part 1 PNG card in ${cardDir}`);
    return { ok: false, errors, warnings, summary };
  }

  let cardPayloads;
  try {
    cardPayloads = extractCardPayloadsFromPng(fs.readFileSync(pngPath));
  } catch (err) {
    errors.push(`Failed to decode Part 1 PNG chunks (${pngPath}): ${err.message}`);
    return { ok: false, errors, warnings, summary };
  }

  if (!cardPayloads.chara || !cardPayloads.ccv3) {
    errors.push('Part 1 PNG card must contain both V2 (chara) and V3 (ccv3) embedded payloads');
  }
  const ccv3 = cardPayloads.ccv3 || cardPayloads.chara;
  const worldbookEntries = ccv3?.data?.character_book?.entries || [];
  const firstMes = ccv3?.data?.first_mes || '';
  if (!firstMes.includes('.load(') && !firstMes.includes('fetch(')) {
    errors.push('Part 1 card first_mes is missing the remote loader shell');
  }

  // Verify ZIP archive integrity & unpack entries in memory
  const zipPath = path.join(deployDir, manifest.zipFile || `${slug}-assets.zip`);
  let zipFiles = {};
  if (!fs.existsSync(zipPath)) {
    errors.push(`Missing Part 2 asset pack ZIP: ${zipPath}`);
  } else {
    const zipBuf = fs.readFileSync(zipPath);
    const actualSha = sha256Hex(zipBuf);
    if (manifest.sha256 && actualSha !== manifest.sha256) {
      errors.push(`ZIP SHA-256 mismatch: manifest=${manifest.sha256}, actual=${actualSha}`);
    }
    if (typeof manifest.totalBytes === 'number' && zipBuf.length !== manifest.totalBytes) {
      errors.push(`ZIP byte-size mismatch: manifest=${manifest.totalBytes}, actual=${zipBuf.length}`);
    }
    try {
      zipFiles = unzipSync(new Uint8Array(zipBuf));
    } catch (err) {
      errors.push(`Failed to unzip ${zipPath} with fflate: ${err.message}`);
    }
  }

  const hasZipAsset = (relPath) => {
    const clean = normalizeRelPath(relPath);
    if (!clean) return false;
    const bytes = zipFiles[clean];
    return Boolean(bytes && bytes.length > 0);
  };

  if (Object.keys(zipFiles).length > 0) {
    if (!hasZipAsset('assets-manifest.json')) {
      errors.push('Asset pack ZIP is missing assets-manifest.json');
    } else {
      try {
        JSON.parse(Buffer.from(zipFiles['assets-manifest.json']).toString('utf8'));
      } catch (err) {
        errors.push(`assets-manifest.json inside ZIP is invalid JSON: ${err.message}`);
      }
    }
    for (const mf of manifest.files || []) {
      const norm = normalizeRelPath(mf.path);
      if (!hasZipAsset(norm)) {
        errors.push(`File listed in pack-manifest.json is missing or empty inside ZIP: ${norm}`);
      }
    }
    // Zero-dead-asset check: every file packed into ZIP (except assets-manifest.json) must be referenced
    const referencedAssets = collectAssetPaths(gameConfig.assets || {});
    const orphanZipFiles = Object.keys(zipFiles).filter((k) => {
      const norm = normalizeRelPath(k);
      if (!norm || norm === 'assets-manifest.json' || norm.endsWith('/')) return false;
      return !referencedAssets.has(norm);
    });
    if (orphanZipFiles.length > 0) {
      errors.push(
        `Orphan/unreferenced asset files packed inside ZIP (remove unused bloat or wire them into blueprint): ${orphanZipFiles.slice(0, 8).join(', ')}${orphanZipFiles.length > 8 ? ` (+${orphanZipFiles.length - 8} more)` : ''}`
      );
    }
  }

  // Zero-junk worldbook check: catch disabled/empty legacy divider stubs copied from source cards
  const junkWbEntries = worldbookEntries.filter(
    (e) => e.enabled === false || !String(e.content || '').trim() || !Array.isArray(e.keys) || e.keys.length === 0
  );
  if (junkWbEntries.length > 0) {
    errors.push(
      `Part 1 worldbook contains ${junkWbEntries.length} disabled, empty, or keyless junk entries (e.g. "${junkWbEntries[0]?.comment || junkWbEntries[0]?.id}") — strip legacy directory dividers and unused stubs`
    );
  }

  // Anti-SVG check on built config
  const svgPaths = collectSvgPaths(gameConfig.assets || {}, 'assets');
  for (const sp of svgPaths) {
    errors.push(`SVG artwork is forbidden in built package (${sp})`);
  }

  // Worldbook parity between Part 1 PNG and Part 2 HTML
  const htmlWbCount = (gameConfig.worldbookEntries || []).length;
  if (worldbookEntries.length === 0) {
    errors.push('Part 1 PNG character_book has 0 entries');
  } else if (htmlWbCount !== worldbookEntries.length) {
    errors.push(
      `Worldbook drift: Part 1 PNG has ${worldbookEntries.length} entries, but Part 2 index.html has ${htmlWbCount}`
    );
  }

  // Preview hero background check
  if (gameConfig.previewBgUrl) {
    const previewFilename = path.basename(gameConfig.previewBgUrl.split('?')[0]);
    const localPreview = path.join(deployDir, 'preview', previewFilename);
    if (!fs.existsSync(localPreview)) {
      errors.push(`previewBgUrl points to missing file: remote-deploy/preview/${previewFilename}`);
    }
  }

  // --- 2. Core & Module Worldbook Trigger Tags ---
  const enabledModules = new Set(gameConfig.enabledModules || []);
  const requiredModeTags = [
    '[TAG:SYSTEM_BASE]',
    '[TAG:ROLE_DESC]',
    '[TAG:MODE_GAL]',
    '[TAG:MODE_STORY]',
    '[TAG:MODE_COMPRESS]',
  ];
  if (enabledModules.has('phone')) requiredModeTags.push('[TAG:MODE_SMS]', '[TAG:MODE_SOCIAL]');
  if (enabledModules.has('schedule')) requiredModeTags.push('[TAG:MODE_PLAN]', '[TAG:MODE_MORNING]');
  if (enabledModules.has('inventory')) requiredModeTags.push('[TAG:MODE_ITEM]');

  summary.modes.required = requiredModeTags;
  for (const tag of requiredModeTags) {
    const matched = matchWorldbookTag(worldbookEntries, tag);
    if (matched.length === 0) {
      errors.push(`Worldbook trigger missing or disabled: ${tag}`);
    } else {
      const hasBody = matched.some((e) => String(e.content || '').trim().length > 0);
      if (!hasBody) {
        errors.push(`Worldbook entry for ${tag} has empty content`);
      } else {
        summary.modes.matched.push(tag);
      }
    }
  }

  const systemBaseEntries = matchWorldbookTag(worldbookEntries, '[TAG:SYSTEM_BASE]');
  const systemBaseText = systemBaseEntries.map((e) => e.content || '').join('\n');

  // --- 3. Every Character Triggerability Check ---
  const characters = gameConfig.characters || [];
  const charMap = new Map();
  summary.characters.total = characters.length;

  if (characters.length === 0) {
    errors.push('GameConfig declares 0 characters');
  }

  for (const char of characters) {
    charMap.set(char.id, char);
    const charErrors = [];
    const roleTag = `[TAG:ROLE_${String(char.id).toUpperCase()}]`;
    const roleEntries = matchWorldbookTag(worldbookEntries, roleTag);

    if (roleEntries.length === 0) {
      charErrors.push(`Character "${char.id}" (${char.name}) worldbook trigger ${roleTag} is missing or disabled`);
    } else if (!roleEntries.some((e) => String(e.content || '').includes(char.name))) {
      warnings.push(`Worldbook entry ${roleTag} does not mention character display name "${char.name}"`);
    }

    const exprDefs = char.expressions || [];
    if (exprDefs.length === 0) {
      charErrors.push(`Character "${char.id}" declares 0 expressions`);
    }

    const charSprites = gameConfig.assets?.sprites?.[char.id] || {};
    const verifiedExprs = [];
    for (const expr of exprDefs) {
      const spriteRel = charSprites[expr.id];
      if (!spriteRel) {
        charErrors.push(`Character "${char.id}" expression "${expr.id}" has no path in assets.sprites`);
      } else if (!hasZipAsset(spriteRel)) {
        charErrors.push(`Character "${char.id}" expression "${expr.id}" asset missing from ZIP: ${spriteRel}`);
      } else {
        // Simulate DSL mount + dialogue for this exact character + expression
        const simLines = parseGalScriptStatic([
          `@show ${char.id} center ${expr.id}`,
          `[${char.id}][${expr.id}]测试台词`,
        ]);
        const stage = computeStageAtStatic(simLines, 1, '', null, {});
        const mounted = stage.sprites[char.id];
        if (!mounted || mounted.exprId !== expr.id) {
          charErrors.push(`DSL stage simulation failed to mount "${char.id}" with expression "${expr.id}"`);
        } else {
          verifiedExprs.push(expr.id);
        }
      }
    }

    // Verify avatar resolution (explicit avatar or fallback to normal/first sprite)
    const explicitAvatar = gameConfig.assets?.avatars?.[char.id];
    const fallbackSprite =
      charSprites.normal || charSprites.default || Object.values(charSprites)[0] || null;
    if (explicitAvatar) {
      if (!hasZipAsset(explicitAvatar)) {
        charErrors.push(`Character "${char.id}" avatar missing from ZIP: ${explicitAvatar}`);
      }
    } else if (!fallbackSprite || !hasZipAsset(fallbackSprite)) {
      charErrors.push(`Character "${char.id}" has neither avatar nor valid fallback sprite in ZIP`);
    }

    if (charErrors.length === 0) {
      summary.characters.passed++;
    } else {
      errors.push(...charErrors);
    }
    summary.characters.details.push({
      id: char.id,
      name: char.name,
      roleTag,
      worldbookTriggered: roleEntries.length > 0,
      expressionsTotal: exprDefs.length,
      expressionsVerified: verifiedExprs.length,
      ok: charErrors.length === 0,
    });
  }

  // --- 4. Every Scene / Location / Background / CG Triggerability Check ---
  const locations = gameConfig.locations || [];
  const locMap = new Map();
  const bgMap = gameConfig.assets?.backgrounds || {};
  const cgMap = gameConfig.assets?.cgs || {};
  summary.scenes.total = locations.length;
  summary.backgrounds.total = Object.keys(bgMap).length;
  summary.cgs.total = Object.keys(cgMap).length;

  if (locations.length === 0) {
    errors.push('GameConfig declares 0 locations/scenes');
  }

  for (const [bgId, relPath] of Object.entries(bgMap)) {
    if (!hasZipAsset(relPath)) {
      errors.push(`Background "${bgId}" asset missing from ZIP: ${relPath}`);
    } else {
      const sim = parseGalScriptStatic([`@bg ${bgId}`, '[narrator]场景测试']);
      const stage = computeStageAtStatic(sim, 1, '', null, {});
      if (stage.bgId !== bgId) {
        errors.push(`DSL @bg simulation failed for background "${bgId}"`);
      } else {
        summary.backgrounds.passed++;
      }
    }
  }

  for (const [cgId, relPath] of Object.entries(cgMap)) {
    if (!hasZipAsset(relPath)) {
      errors.push(`CG "${cgId}" asset missing from ZIP: ${relPath}`);
    } else {
      const simOn = parseGalScriptStatic([`@cg ${cgId}`, '[narrator]CG展示']);
      const stageOn = computeStageAtStatic(simOn, 1, '', null, {});
      const simOff = parseGalScriptStatic([`@cg ${cgId}`, '@cg off', '[narrator]CG关闭']);
      const stageOff = computeStageAtStatic(simOff, 2, '', null, {});
      if (stageOn.cgId !== cgId || stageOff.cgId !== null) {
        errors.push(`DSL @cg show/off simulation failed for CG "${cgId}"`);
      } else {
        summary.cgs.passed++;
      }
    }
  }

  for (const loc of locations) {
    locMap.set(loc.id, loc);
    const locErrors = [];
    const bgId = loc.defaultBg || loc.id;
    const bgPath = bgMap[bgId];

    if (!bgPath) {
      locErrors.push(`Scene/location "${loc.id}" (${loc.name}) references undeclared background "${bgId}"`);
    } else if (!hasZipAsset(bgPath)) {
      locErrors.push(`Scene/location "${loc.id}" (${loc.name}) background "${bgId}" missing from ZIP: ${bgPath}`);
    }

    if (systemBaseText && !systemBaseText.includes(loc.id)) {
      locErrors.push(
        `Scene/location "${loc.id}" (${loc.name}) is missing from [TAG:SYSTEM_BASE] so the LLM cannot discover or trigger it`
      );
    }

    if (enabledModules.has('map')) {
      const validCoords =
        typeof loc.mapX === 'number' &&
        typeof loc.mapY === 'number' &&
        loc.mapX >= 0 &&
        loc.mapX <= 100 &&
        loc.mapY >= 0 &&
        loc.mapY <= 100;
      if (!validCoords) {
        locErrors.push(
          `Scene/location "${loc.id}" (${loc.name}) has invalid mapX/mapY coordinates for enabled "map" module`
        );
      }
    }

    if (locErrors.length === 0) {
      summary.scenes.passed++;
    } else {
      errors.push(...locErrors);
    }
    summary.scenes.details.push({
      id: loc.id,
      name: loc.name,
      bgId,
      inSystemBase: systemBaseText.includes(loc.id),
      bgAssetReady: Boolean(bgPath && hasZipAsset(bgPath)),
      ok: locErrors.length === 0,
    });
  }

  if (enabledModules.has('map')) {
    if (!gameConfig.assets?.mapImage) {
      warnings.push('Module "map" is enabled, but assets.mapImage is not configured (MapPanel will use fallback surface)');
    } else if (!hasZipAsset(gameConfig.assets.mapImage)) {
      errors.push(`Module "map" assets.mapImage is missing from ZIP: ${gameConfig.assets.mapImage}`);
    }
  }

  // --- 5. Adaptive Module Initial Data Referential Integrity ---
  const initMod = gameConfig.initialModuleData || {};
  if (initMod.smsThreads) {
    for (const cid of Object.keys(initMod.smsThreads)) {
      if (!charMap.has(cid)) {
        errors.push(`initialModuleData.smsThreads references unknown character "${cid}"`);
      }
    }
  }
  for (const post of initMod.socialPosts || []) {
    if (post.char_id && !charMap.has(post.char_id)) {
      errors.push(`initialModuleData.socialPosts[${post.id}] references unknown character "${post.char_id}"`);
    }
    for (const cm of post.comments || []) {
      if (cm.char_id && !charMap.has(cm.char_id)) {
        errors.push(`initialModuleData.socialPosts[${post.id}].comments references unknown character "${cm.char_id}"`);
      }
    }
  }
  for (const slot of initMod.scheduleSlots || []) {
    if (slot.location_id && !locMap.has(slot.location_id)) {
      errors.push(`initialModuleData.scheduleSlots[${slot.id}] references unknown location "${slot.location_id}"`);
    }
    for (const pid of slot.participants || []) {
      if (!charMap.has(pid)) {
        errors.push(`initialModuleData.scheduleSlots[${slot.id}] references unknown participant "${pid}"`);
      }
    }
  }
  for (const item of initMod.items || []) {
    const iconPath = gameConfig.assets?.items?.[item.icon || item.id];
    if (iconPath && !hasZipAsset(iconPath)) {
      errors.push(`initialModuleData.items[${item.id}] icon missing from ZIP: ${iconPath}`);
    }
  }
  for (const [itemId, relPath] of Object.entries(gameConfig.assets?.items || {})) {
    if (!hasZipAsset(relPath)) {
      errors.push(`assets.items.${itemId} missing from ZIP: ${relPath}`);
    }
  }

  // --- 6. Opening Script Dry-Run (Playback Simulation) ---
  const opening = gameConfig.opening || {};
  if (opening.locationId && !locMap.has(opening.locationId)) {
    errors.push(`opening.locationId "${opening.locationId}" does not match any declared location`);
  }
  const parsedOpening = parseGalScriptStatic(opening.script || []);
  const openingErrors = [];
  summary.openingDryRun.totalLines = parsedOpening.length;

  for (let i = 0; i < parsedOpening.length; i++) {
    const ln = parsedOpening[i];
    if (ln.kind === 'bg') {
      if (!bgMap[ln.bgId] || !hasZipAsset(bgMap[ln.bgId])) {
        openingErrors.push(`opening.script[${i}] "@bg ${ln.bgId}" references missing background asset`);
      }
    } else if (ln.kind === 'cg' && ln.cgId) {
      if (!cgMap[ln.cgId] || !hasZipAsset(cgMap[ln.cgId])) {
        openingErrors.push(`opening.script[${i}] "@cg ${ln.cgId}" references missing CG asset`);
      }
    } else if (ln.kind === 'show' || ln.kind === 'move' || ln.kind === 'hide') {
      const ch = charMap.get(ln.charId);
      if (!ch) {
        openingErrors.push(`opening.script[${i}] "${ln.raw}" references unknown character "${ln.charId}"`);
      } else if (ln.exprId) {
        const hasExpr = (ch.expressions || []).some((e) => e.id === ln.exprId);
        const spriteRel = gameConfig.assets?.sprites?.[ln.charId]?.[ln.exprId];
        if (!hasExpr || !spriteRel || !hasZipAsset(spriteRel)) {
          openingErrors.push(
            `opening.script[${i}] "${ln.raw}" references missing expression "${ln.exprId}" for character "${ln.charId}"`
          );
        }
      }
    } else if (ln.kind === 'dialogue') {
      const ch = charMap.get(ln.charId);
      if (!ch) {
        openingErrors.push(`opening.script[${i}] "${ln.raw}" references unknown character "${ln.charId}"`);
      } else {
        const hasExpr = (ch.expressions || []).some((e) => e.id === ln.exprId);
        const spriteRel = gameConfig.assets?.sprites?.[ln.charId]?.[ln.exprId];
        if (!hasExpr || !spriteRel || !hasZipAsset(spriteRel)) {
          openingErrors.push(
            `opening.script[${i}] dialogue references missing expression "${ln.exprId}" for character "${ln.charId}"`
          );
        }
      }
      if (!ln.text) {
        openingErrors.push(`opening.script[${i}] dialogue line has empty text`);
      }
    } else if (ln.kind === 'bgm' && ln.bgmId) {
      const bgmRel = gameConfig.assets?.audio?.bgm?.[ln.bgmId];
      if (bgmRel && !hasZipAsset(bgmRel)) {
        openingErrors.push(`opening.script[${i}] "@bgm ${ln.bgmId}" asset missing from ZIP: ${bgmRel}`);
      }
    } else if (ln.kind === 'sfx') {
      const sfxRel = gameConfig.assets?.audio?.sfx?.[ln.sfxId];
      if (sfxRel && !hasZipAsset(sfxRel)) {
        openingErrors.push(`opening.script[${i}] "@sfx ${ln.sfxId}" asset missing from ZIP: ${sfxRel}`);
      }
    }
  }

  // Step through every displayable line in opening.script
  const firstBg =
    parsedOpening.find((l) => l.kind === 'bg')?.bgId ||
    locations[0]?.defaultBg ||
    Object.keys(bgMap)[0] ||
    '';

  let idx = findNextDisplayableIndex(parsedOpening, -1);
  let stepsExecuted = 0;
  let curBg = firstBg;
  let curCg = null;
  let curSprites = {};
  if (idx >= parsedOpening.length) {
    openingErrors.push('opening.script contains 0 displayable dialogue/narrator/npc lines');
  } else {
    while (idx < parsedOpening.length) {
      const st = computeStageAtStatic(parsedOpening, idx, curBg, curCg, curSprites);
      curBg = st.bgId;
      curCg = st.cgId;
      curSprites = st.sprites;
      if (!curBg || !bgMap[curBg] || !hasZipAsset(bgMap[curBg])) {
        openingErrors.push(`Opening step #${stepsExecuted + 1} (line ${idx}) resolved invalid background "${curBg}"`);
      }
      stepsExecuted++;
      idx = findNextDisplayableIndex(parsedOpening, idx);
    }
  }

  const openingChoices = opening.choices || [];
  if (openingChoices.length === 0) {
    openingErrors.push('opening.choices is empty — player would be soft-locked after the opening scene');
  } else {
    openingChoices.forEach((c, i) => {
      if (!c.id || !String(c.text || '').trim()) {
        openingErrors.push(`opening.choices[${i}] is missing id or text`);
      }
    });
  }

  summary.openingDryRun.displayableLines = parsedOpening.filter(isDisplayable).length;
  summary.openingDryRun.stepsExecuted = stepsExecuted;
  summary.openingDryRun.choicesCount = openingChoices.length;
  summary.openingDryRun.passed = openingErrors.length === 0;
  errors.push(...openingErrors);

  // --- 7. Full Story Arc & Ending State-Machine Simulation ---
  const chapters = gameConfig.storyArc?.chapters || [];
  const endings = gameConfig.storyArc?.endings || [];
  summary.chapters.total = chapters.length;
  summary.endings.total = endings.length;

  if (chapters.length === 0) {
    errors.push('storyArc.chapters is empty — no playable chapter structure');
  }

  // Initialize virtual game state mirroring `createInitialGameState`
  const initStats = {};
  for (const s of gameConfig.stats || []) {
    initStats[s.id] = s.initial ?? s.min ?? 0;
  }
  const initAffection = {};
  for (const c of characters) {
    initAffection[c.id] = c.initialAffection ?? 20;
  }
  let simState = {
    locationId: opening.locationId || locations[0]?.id || '',
    timeLabel: opening.timeLabel || 'Day 01 · Morning',
    chapterId: chapters[0]?.id || '',
    endingId: null,
    stats: initStats,
    affection: initAffection,
    flags: [],
  };

  const simErrors = [];
  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i];
    const chTag = `[TAG:CHAPTER_${String(ch.id).toUpperCase()}]`;
    const chEntries = matchWorldbookTag(worldbookEntries, chTag);
    const chErrors = [];

    if (chEntries.length === 0) {
      chErrors.push(`Chapter "${ch.id}" (${ch.title}) worldbook trigger ${chTag} is missing or disabled`);
    } else if (!chEntries.some((e) => String(e.content || '').includes(ch.objective))) {
      warnings.push(`Chapter worldbook entry ${chTag} does not include chapter objective`);
    }

    // Advance virtual state to this chapter, visit a location, exercise character & stat deltas
    const targetLoc = locations[i % Math.max(1, locations.length)];
    const targetChar = characters[i % Math.max(1, characters.length)];
    const targetStat = (gameConfig.stats || [])[0];
    const delta = {
      chapter_id: ch.id,
      location_id: targetLoc?.id,
      time_label: `Day ${String(i + 1).padStart(2, '0')} · 16:00`,
      affection: targetChar ? { [targetChar.id]: 5 } : undefined,
      stats: targetStat ? { [targetStat.id]: 5 } : undefined,
      flags_set: [`visited_${ch.id}`],
    };
    simState = applyStateDeltaStatic(gameConfig, simState, delta);
    summary.storySimulation.turnsSimulated++;
    summary.storySimulation.chaptersVisited.push(simState.chapterId);

    if (simState.chapterId !== ch.id) {
      chErrors.push(`State transition failed to enter chapter "${ch.id}"`);
    }

    // Simulate the exact worldbook tag bundle that `invokeTaggedMode` sends during this chapter
    const activeTags = [
      '[TAG:SYSTEM_BASE]',
      '[TAG:ROLE_DESC]',
      ...characters.map((c) => `[TAG:ROLE_${String(c.id).toUpperCase()}]`),
      `[TAG:CHAPTER_${String(simState.chapterId).toUpperCase()}]`,
      '[TAG:MODE_GAL]',
    ];
    for (const t of activeTags) {
      if (matchWorldbookTag(worldbookEntries, t).length === 0) {
        chErrors.push(`Chapter "${ch.id}" runtime tag bundle failed to activate ${t}`);
      }
    }

    // Simulate a generated turn script using this chapter's target location and character
    if (targetLoc && targetChar) {
      const bgId = targetLoc.defaultBg || targetLoc.id;
      const exprId = targetChar.expressions?.[0]?.id || 'normal';
      const turnLines = parseGalScriptStatic([
        `@bg ${bgId}`,
        `@show ${targetChar.id} center ${exprId}`,
        `[${targetChar.id}][${exprId}]第 ${i + 1} 幕测试对白。`,
      ]);
      const st = computeStageAtStatic(turnLines, 2, simState.locationId, null, {});
      if (st.bgId !== bgId || st.sprites[targetChar.id]?.exprId !== exprId) {
        chErrors.push(`Chapter "${ch.id}" turn script simulation failed to render stage`);
      }
    }

    if (chErrors.length === 0) {
      summary.chapters.passed++;
    } else {
      errors.push(...chErrors);
      simErrors.push(...chErrors);
    }
    summary.chapters.details.push({
      id: ch.id,
      title: ch.title,
      chapterTag: chTag,
      worldbookTriggered: chEntries.length > 0,
      ok: chErrors.length === 0,
    });
  }

  // Test every declared ending reachability & terminal state
  const seenEndingIds = new Set();
  for (const ending of endings) {
    const endErrors = [];
    if (!ending.id || seenEndingIds.has(ending.id)) {
      endErrors.push(`Duplicate or empty ending id: "${ending.id}"`);
    } else {
      seenEndingIds.add(ending.id);
    }
    if (!ending.title) endErrors.push(`Ending "${ending.id}" is missing title`);
    if (!ending.condition) endErrors.push(`Ending "${ending.id}" is missing condition`);
    if (systemBaseText && ending.id && !systemBaseText.includes(ending.id)) {
      endErrors.push(`Ending "${ending.id}" (${ending.title}) is missing from [TAG:SYSTEM_BASE]`);
    }

    const endState = applyStateDeltaStatic(gameConfig, simState, { ending_id: ending.id });
    if (endState.endingId !== ending.id) {
      endErrors.push(`State transition failed to reach ending "${ending.id}"`);
    } else {
      summary.storySimulation.endingsTested.push(ending.id);
    }

    if (endErrors.length === 0) {
      summary.endings.passed++;
    } else {
      errors.push(...endErrors);
      simErrors.push(...endErrors);
    }
    summary.endings.details.push({
      id: ending.id,
      title: ending.title,
      inSystemBase: Boolean(systemBaseText && ending.id && systemBaseText.includes(ending.id)),
      ok: endErrors.length === 0,
    });
  }

  if (endings.length === 0) {
    warnings.push('storyArc.endings is empty; recommend declaring 3-4 endings for a complete linear Galgame arc');
  }

  summary.storySimulation.passed =
    simErrors.length === 0 &&
    summary.openingDryRun.passed &&
    summary.chapters.total > 0 &&
    summary.chapters.passed === summary.chapters.total &&
    summary.endings.passed === summary.endings.total;

  // --- 8. Gameplay & Difficulty Balance Audit (游戏性与合适难度) ---
  const gameplayErrors = [];
  const stats = gameConfig.stats || [];
  summary.gameplay.statsChecked = stats.length;

  for (const st of stats) {
    const min = typeof st.min === 'number' ? st.min : 0;
    const max = typeof st.max === 'number' ? st.max : 100;
    const init = typeof st.initial === 'number' ? st.initial : min;
    if (min >= max) {
      gameplayErrors.push(`Gameplay stat "${st.id}" has invalid range: min (${min}) >= max (${max})`);
    }
    if (init < min || init > max) {
      gameplayErrors.push(`Gameplay stat "${st.id}" initial (${init}) is outside [${min}, ${max}]`);
    }
    if (init >= max) {
      warnings.push(`Gameplay stat "${st.id}" starts already at max (${init}/${max}), leaving no progression room`);
    }
  }

  // Validate numeric thresholds referenced in ending conditions & chapter advanceConditions
  const thresholdTexts = [
    ...endings.map((e) => ({ scope: `ending "${e.id}"`, text: String(e.condition || '') })),
    ...chapters.map((c) => ({ scope: `chapter "${c.id}"`, text: String(c.advanceCondition || '') })),
  ];
  const thresholdRe = /([^\s,，。；;且与和]{1,18}?)\s*(?:>=|≥|<=|≤|达到|超过|不低于)\s*(\d+(?:\.\d+)?)\s*%?/g;

  for (const item of thresholdTexts) {
    let m;
    while ((m = thresholdRe.exec(item.text)) !== null) {
      const subject = m[1];
      const val = Number(m[2]);
      if (Number.isNaN(val)) continue;
      summary.gameplay.thresholdsChecked++;

      if (subject.includes('好感') || subject.includes('羁绊') || subject.toLowerCase().includes('affection')) {
        if (val < 0 || val > 100) {
          gameplayErrors.push(
            `Impossible difficulty in ${item.scope}: "${m[0]}" exceeds valid affection range [0, 100]`
          );
        } else if (val >= 98) {
          warnings.push(`Very punishing difficulty in ${item.scope}: "${m[0]}" (>= 98 affection may be overly grindy)`);
        } else if (item.scope.startsWith('ending')) {
          const matchedChar = characters.find((c) => subject.includes(c.name) || subject.includes(c.id));
          const baseAff = matchedChar ? matchedChar.initialAffection ?? 20 : null;
          if (baseAff !== null && baseAff >= val) {
            warnings.push(
              `Trivial difficulty in ${item.scope}: "${m[0]}" is already satisfied by initialAffection (${baseAff})`
            );
          }
        }
      } else {
        const matchedStat = stats.find(
          (s) =>
            subject.includes(s.label) ||
            subject.toLowerCase().includes(String(s.id).toLowerCase())
        );
        if (matchedStat) {
          const sMin = typeof matchedStat.min === 'number' ? matchedStat.min : 0;
          const sMax = typeof matchedStat.max === 'number' ? matchedStat.max : 100;
          const sInit = typeof matchedStat.initial === 'number' ? matchedStat.initial : sMin;
          if (val < sMin || val > sMax) {
            gameplayErrors.push(
              `Impossible difficulty in ${item.scope}: "${m[0]}" exceeds stat "${matchedStat.id}" range [${sMin}, ${sMax}]`
            );
          } else if (item.scope.startsWith('ending') && sInit >= val) {
            warnings.push(
              `Trivial difficulty in ${item.scope}: "${m[0]}" is already satisfied by initial stat "${matchedStat.id}" (${sInit})`
            );
          }
        }
      }
    }
  }

  const uniqueChoiceTexts = new Set(openingChoices.map((c) => String(c.text || '').trim()).filter(Boolean));
  summary.gameplay.uniqueOpeningChoices = uniqueChoiceTexts.size;
  if (uniqueChoiceTexts.size < 2) {
    gameplayErrors.push(
      `Gameplay choices too narrow: opening.choices must provide at least 2 distinct player options (found ${uniqueChoiceTexts.size})`
    );
  }
  if (endings.length === 1) {
    warnings.push('Only 1 ending declared; consider adding at least 2 differentiated endings (e.g., True/Good + Normal) for replayability');
  }

  summary.gameplay.passed = gameplayErrors.length === 0;
  errors.push(...gameplayErrors);

  // --- 9. Pacing & Non-Dragging Flow Audit (正确且不拖沓的流程) ---
  const pacingErrors = [];
  const openDisp = summary.openingDryRun.displayableLines;
  summary.pacing.openingDisplayableLines = openDisp;
  if (openDisp < 2) {
    pacingErrors.push(`Opening scene too abrupt (${openDisp} displayable lines; recommend 4-16 lines before first choice)`);
  } else if (openDisp > 35) {
    pacingErrors.push(`Opening scene too bloated/dragging (${openDisp} displayable lines before first player choice; keep <= 35)`);
  }

  const nonFinalChapters = Math.max(0, chapters.length - 1);
  summary.pacing.nonFinalChapters = nonFinalChapters;
  let chaptersWithAdv = 0;
  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i];
    const isFinal = i === chapters.length - 1;
    if (!isFinal) {
      if (String(ch.advanceCondition || '').trim().length >= 4) {
        chaptersWithAdv++;
      } else {
        pacingErrors.push(
          `Chapter "${ch.id}" (${ch.title}) is missing a concrete advanceCondition — AI may stall or drag without knowing when to advance to the next chapter`
        );
      }
    }
    if ((!ch.keyEvents || ch.keyEvents.length === 0) && !String(ch.summary || '').trim()) {
      warnings.push(`Chapter "${ch.id}" has neither keyEvents nor summary; add concrete beats to prevent aimless pacing`);
    }
    if (Array.isArray(ch.keyEvents) && ch.keyEvents.length > 8) {
      warnings.push(`Chapter "${ch.id}" lists ${ch.keyEvents.length} keyEvents (> 8 may feel bloated/dragging)`);
    }
  }
  summary.pacing.chaptersWithAdvanceCondition = chaptersWithAdv;

  const modeGalEntries = matchWorldbookTag(worldbookEntries, '[TAG:MODE_GAL]');
  const modeGalText = modeGalEntries.map((e) => e.content || '').join('\n');
  const hasAntiDragRule =
    /严禁.*(?:拖沓|原地打转|过早跳过|过早跳章)/.test(modeGalText) ||
    modeGalText.includes('advanceCondition') ||
    modeGalText.includes('keyEvents');
  summary.pacing.antiDragPromptPresent = hasAntiDragRule;
  if (!hasAntiDragRule) {
    pacingErrors.push('[TAG:MODE_GAL] is missing chapter pacing & anti-dragging instructions for the LLM');
  }

  if (chapters.length > 12) {
    warnings.push(`Story arc has ${chapters.length} chapters (> 12 may feel overly long/dragging)`);
  }

  summary.pacing.passed = pacingErrors.length === 0;
  errors.push(...pacingErrors);

  // --- 10. SillyTavern AI Progression Readiness (酒馆内 AI 能否正确推进剧情) ---
  const stAiErrors = [];
  const wbMeta = ccv3?.data?.character_book || {};
  const tokenBudget = typeof wbMeta.token_budget === 'number' ? wbMeta.token_budget : 0;
  const scanDepth = typeof wbMeta.scan_depth === 'number' ? wbMeta.scan_depth : 0;
  summary.sillyTavernAi.tokenBudget = tokenBudget;
  summary.sillyTavernAi.scanDepth = scanDepth;

  if (scanDepth < 2) {
    stAiErrors.push(`Part 1 character_book.scan_depth (${scanDepth}) is too low (< 2); [TAG:*] worldbook routing may fail in SillyTavern`);
  }

  // Estimate peak active worldbook characters -> approximate tokens (~1.35 chars/token for CJK+JSON mix)
  const roleEntryChars = characters.reduce((acc, c) => {
    const ents = matchWorldbookTag(worldbookEntries, `[TAG:ROLE_${String(c.id).toUpperCase()}]`);
    return acc + ents.reduce((s, e) => s + String(e.content || '').length, 0);
  }, 0);
  const longestChapterChars = chapters.reduce((maxLen, ch) => {
    const ents = matchWorldbookTag(worldbookEntries, `[TAG:CHAPTER_${String(ch.id).toUpperCase()}]`);
    const len = ents.reduce((s, e) => s + String(e.content || '').length, 0);
    return Math.max(maxLen, len);
  }, 0);
  const peakChars = systemBaseText.length + roleEntryChars + longestChapterChars + modeGalText.length + 200;
  const estTokens = Math.ceil(peakChars / 1.35);
  summary.sillyTavernAi.estimatedPeakTokens = estTokens;

  if (tokenBudget > 0 && estTokens > tokenBudget * 0.92) {
    stAiErrors.push(
      `Worldbook token_budget (${tokenBudget}) is too small for peak per-turn active entries (~${estTokens} tokens) — SillyTavern would truncate [TAG:MODE_GAL] or chapter guidance!`
    );
  }

  const requiredGalSchemaFields = [
    'script',
    'choices',
    'state_delta',
    'chapter_id',
    'ending_id',
    'affection',
    'stats',
    'location_id',
  ];
  const missingGalFields = requiredGalSchemaFields.filter((f) => !modeGalText.includes(f));
  summary.sillyTavernAi.modeGalSchemaReady = missingGalFields.length === 0;
  if (missingGalFields.length > 0) {
    stAiErrors.push(
      `[TAG:MODE_GAL] prompt is missing required progression fields: ${missingGalFields.join(', ')}`
    );
  }

  const requiredRuntimeHooks = [
    'TavernHelper',
    'chat_history',
    'should_scan',
    'custom_api',
    '[TAG:MODE_COMPRESS]',
    'responseFixerEnabled',
    'TRUNCATED_JSON',
    'sillytavern-default',
  ];
  const missingRuntimeHooks = requiredRuntimeHooks.filter((token) => !htmlText.includes(token));
  summary.sillyTavernAi.runtimeHooksReady = missingRuntimeHooks.length === 0;
  if (missingRuntimeHooks.length > 0) {
    stAiErrors.push(
      `Built remote-deploy/index.html is missing SillyTavern AI-progression runtime hooks: ${missingRuntimeHooks.join(', ')}`
    );
  }

  if (firstMes.includes('<your-remote-host>') || firstMes.includes('example.com/placeholder')) {
    stAiErrors.push('Part 1 first_mes still contains an unreplaced placeholder remote URL');
  }

  summary.sillyTavernAi.passed = stAiErrors.length === 0;
  errors.push(...stAiErrors);

  // --- 11. SillyTavern Preset Existence & Format-Guard Verification (存在预设) ---
  const presetErrors = [];
  let presetFilePath = options.presetPath ? path.resolve(options.presetPath) : null;
  if (!presetFilePath) {
    const bundledPresetDir = path.join(root, 'preset');
    if (fs.existsSync(bundledPresetDir)) {
      const firstJson = fs
        .readdirSync(bundledPresetDir)
        .filter((f) => f.toLowerCase().endsWith('.json'))
        .sort()[0];
      if (firstJson) presetFilePath = path.join(bundledPresetDir, firstJson);
    }
  }

  summary.preset.presetFile = presetFilePath;
  if (!presetFilePath || !fs.existsSync(presetFilePath)) {
    presetErrors.push(
      `Missing companion SillyTavern preset JSON under ${path.join(root, 'preset')} (rebuild with cli/build-card.mjs or provide --preset)`
    );
  } else {
    try {
      const presetObj = JSON.parse(fs.readFileSync(presetFilePath, 'utf8'));
      const prompts = Array.isArray(presetObj.prompts) ? presetObj.prompts : [];
      const promptIds = new Set(prompts.map((p) => p.identifier || p.id).filter(Boolean));
      const promptNames = prompts.map((p) => String(p.name || ''));

      const hasMain = promptIds.has('main');
      const hasWi = promptIds.has('worldInfoBefore') || promptIds.has('worldInfoAfter');
      const hasHistory = promptIds.has('chatHistory');
      const hasGuard =
        promptIds.has('ctg-galgame-format-guard-v1') ||
        promptNames.some((n) => n.includes('防掉格式'));

      summary.preset.hasMainPrompt = hasMain;
      summary.preset.hasWorldInfoMarkers = hasWi;
      summary.preset.hasChatHistoryMarker = hasHistory;
      summary.preset.hasFormatGuardPrompt = hasGuard;

      if (!hasMain) presetErrors.push(`Preset "${path.basename(presetFilePath)}" is missing "main" system prompt`);
      if (!hasWi) presetErrors.push(`Preset "${path.basename(presetFilePath)}" is missing worldInfoBefore/worldInfoAfter markers`);
      if (!hasHistory) presetErrors.push(`Preset "${path.basename(presetFilePath)}" is missing "chatHistory" marker`);
      if (!hasGuard) presetErrors.push(`Preset "${path.basename(presetFilePath)}" is missing Galgame format-guard prompt`);

      const orderArr = Array.isArray(presetObj.prompt_order) ? presetObj.prompt_order : [];
      const enabledInOrder = new Set(
        orderArr.flatMap((grp) => (Array.isArray(grp.order) ? grp.order : []))
          .filter((entry) => entry.enabled !== false)
          .map((entry) => entry.identifier)
      );
      if (orderArr.length === 0 || !enabledInOrder.has('main') || !enabledInOrder.has('chatHistory')) {
        presetErrors.push(`Preset "${path.basename(presetFilePath)}" prompt_order does not enable main & chatHistory`);
      }
    } catch (err) {
      presetErrors.push(`Failed to parse companion preset JSON (${presetFilePath}): ${err.message}`);
    }
  }

  const requiredPresetHooks = ['getPreset', 'replacePreset', 'Galgame 防掉格式'];
  const missingPresetHooks = requiredPresetHooks.filter((t) => !htmlText.includes(t));
  summary.preset.runtimeGuardHooksReady = missingPresetHooks.length === 0;
  if (missingPresetHooks.length > 0) {
    presetErrors.push(
      `Built remote-deploy/index.html is missing built-in SillyTavern preset guard hooks: ${missingPresetHooks.join(', ')}`
    );
  }

  summary.preset.passed = presetErrors.length === 0;
  errors.push(...presetErrors);

  const report = {
    ok: errors.length === 0,
    checkedAt: new Date().toISOString(),
    errors,
    warnings,
    summary,
  };
  const routeMap = generateStoryRouteMarkdown(gameConfig, report);
  report.routeMapMarkdown = routeMap.markdown;
  report.routeMapMermaid = routeMap.mermaid;
  return report;
}

// Run as CLI if executed directly
const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirect) {
  const args = parseArgs(process.argv);
  if (!args.dist) {
    console.error('Usage: node cli/verify-package.mjs --dist <dist/slug> [--preset <preset.json>] [--no-report]');
    process.exit(1);
  }
  const distDir = path.resolve(args.dist);
  const report = verifyBuiltPackage(distDir, { presetPath: args.preset || null });
  if (!args['no-report'] && fs.existsSync(distDir)) {
    const outPath = path.join(distDir, 'static-verify-report.json');
    const routeMapPath = path.join(distDir, 'story-route-map.md');
    const jsonReport = { ...report, routeMapPath };
    delete jsonReport.routeMapMarkdown;
    delete jsonReport.routeMapMermaid;
    fs.writeFileSync(outPath, JSON.stringify(jsonReport, null, 2), 'utf8');
    if (report.routeMapMarkdown) {
      fs.writeFileSync(routeMapPath, report.routeMapMarkdown, 'utf8');
    }
    report.routeMapPath = routeMapPath;
  }
  const printable = { ...report };
  delete printable.routeMapMarkdown;
  delete printable.routeMapMermaid;
  console.log(JSON.stringify(printable, null, 2));
  process.exit(report.ok ? 0 : 1);
}
