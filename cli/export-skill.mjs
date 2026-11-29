#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { createZipBuffer, sha256Hex } from './lib/zip-packer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_ZIP = path.join(ROOT, 'card-to-galgame-skill.zip');

const entries = [];

function addFile(srcAbs, zipRel) {
  entries.push({
    name: `card-to-galgame/${zipRel.replace(/\\/g, '/')}`,
    data: fs.readFileSync(srcAbs),
  });
}

function addDir(srcAbs, zipPrefix, filterFn = () => true) {
  for (const item of fs.readdirSync(srcAbs, { withFileTypes: true })) {
    const full = path.join(srcAbs, item.name);
    const rel = zipPrefix ? path.posix.join(zipPrefix, item.name) : item.name;
    if (!filterFn(item.name, rel, item.isDirectory())) continue;
    if (item.isDirectory()) {
      addDir(full, rel, filterFn);
    } else if (item.isFile()) {
      addFile(full, rel);
    }
  }
}

// 1. Skill core: SKILL.md + references/ (including 4 style-refs PNGs)
addDir(path.join(ROOT, '.agents', 'skills', 'card-to-galgame'), '');

// 2. Deterministic CLI toolchain (zero-dep Node.js ESM)
addDir(path.join(ROOT, 'cli'), 'cli');

// 3. Galgame SillyTavern Prompt Preset Template
addDir(path.join(ROOT, 'presets'), 'presets');

// 4. Data-driven Galgame SPA Engine (source + prebuilt single-file dist/index.html)
addDir(path.join(ROOT, 'engine'), 'engine', (name) => name !== 'node_modules');

// 5. Root package.json + README.md for optional engine customization
addFile(path.join(ROOT, 'package.json'), 'package.json');
addFile(path.join(ROOT, 'README.md'), 'README.md');

entries.sort((a, b) => a.name.localeCompare(b.name));

const zipBuf = createZipBuffer(entries);
fs.writeFileSync(OUT_ZIP, zipBuf);

// Verify archive integrity with fflate.unzipSync
const unpacked = unzipSync(new Uint8Array(zipBuf));
const unpackedKeys = Object.keys(unpacked);

console.log(
  JSON.stringify(
    {
      ok: unpackedKeys.length === entries.length,
      zipPath: OUT_ZIP,
      bytes: zipBuf.length,
      mb: Number((zipBuf.length / 1024 / 1024).toFixed(2)),
      sha256: sha256Hex(zipBuf),
      fileCount: unpackedKeys.length,
      files: unpackedKeys,
    },
    null,
    2
  )
);
