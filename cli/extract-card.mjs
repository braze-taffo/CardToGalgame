#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  extractCardPayloadsFromPng,
  stripCardPayloadsFromPng,
} from './lib/png-codec.mjs';
import { sha256Hex } from './lib/zip-packer.mjs';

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

function normalizeCard(raw) {
  const data = raw.data ? { ...raw.data } : { ...raw };
  return {
    spec: raw.spec || 'chara_card_v2',
    spec_version: raw.spec_version || '2.0',
    name: data.name || raw.name || 'Untitled Character',
    creator: data.creator || '',
    character_version: data.character_version || '',
    tags: Array.isArray(data.tags) ? data.tags : [],
    description: data.description || raw.description || '',
    personality: data.personality || raw.personality || '',
    scenario: data.scenario || raw.scenario || '',
    first_mes: data.first_mes || raw.first_mes || '',
    mes_example: data.mes_example || raw.mes_example || '',
    creator_notes: data.creator_notes || raw.creatorcomment || '',
    system_prompt: data.system_prompt || '',
    post_history_instructions: data.post_history_instructions || '',
    alternate_greetings: Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [],
    character_book: data.character_book || null,
    extensions: data.extensions || {},
  };
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.input || !args.out) {
    console.error('Usage: node cli/extract-card.mjs --input <card.png|card.json> --out <work-dir>');
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  const outDir = path.resolve(args.out);
  if (!fs.existsSync(inputPath)) {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(1);
  }
  if (path.dirname(inputPath) === outDir) {
    console.error('Refusing to extract directly into the input file directory. Choose a separate --out directory.');
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const rawBuf = fs.readFileSync(inputPath);
  const inputSha256 = sha256Hex(rawBuf);
  const ext = path.extname(inputPath).toLowerCase();

  let rawCard = null;
  let coverPath = null;

  if (ext === '.png') {
    const payloads = extractCardPayloadsFromPng(rawBuf);
    rawCard = payloads.ccv3 || payloads.chara;
    if (!rawCard) {
      console.error('PNG does not contain a SillyTavern `chara` or `ccv3` tEXt chunk.');
      process.exit(1);
    }
    const cleanCover = stripCardPayloadsFromPng(rawBuf);
    coverPath = path.join(outDir, 'cover.png');
    fs.writeFileSync(coverPath, cleanCover);
  } else if (ext === '.json') {
    rawCard = JSON.parse(rawBuf.toString('utf8'));
  } else {
    console.error(`Unsupported input extension: ${ext} (expected .png or .json)`);
    process.exit(1);
  }

  const normalized = normalizeCard(rawCard);
  const sourceCardPath = path.join(outDir, 'source-card.json');
  fs.writeFileSync(sourceCardPath, JSON.stringify(rawCard, null, 2), 'utf8');

  const wbEntries = normalized.character_book?.entries || [];
  const summary = {
    sourceFile: path.basename(inputPath),
    sourceBytes: rawBuf.length,
    sourceSha256: inputSha256,
    coverPng: coverPath ? path.relative(outDir, coverPath) : null,
    name: normalized.name,
    creator: normalized.creator,
    tags: normalized.tags,
    description: normalized.description,
    personality: normalized.personality,
    scenario: normalized.scenario,
    first_mes: normalized.first_mes,
    mes_example: normalized.mes_example,
    creator_notes: normalized.creator_notes,
    system_prompt: normalized.system_prompt,
    alternate_greetings_count: normalized.alternate_greetings.length,
    alternate_greetings: normalized.alternate_greetings,
    worldbook_name: normalized.character_book?.name || null,
    worldbook_entry_count: wbEntries.length,
    worldbook_entries: wbEntries.map((e, i) => ({
      index: i,
      comment: e.comment || '',
      keys: e.keys || [],
      constant: Boolean(e.constant),
      enabled: e.enabled !== false,
      content: e.content || '',
    })),
  };

  const summaryPath = path.join(outDir, 'source-summary.json');
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8');

  console.log(JSON.stringify({
    ok: true,
    outDir,
    sourceCardPath,
    summaryPath,
    coverPath,
    name: summary.name,
    worldbookEntries: summary.worldbook_entry_count,
  }, null, 2));
}

main();
