import type { DialogueFx, ParsedScriptLine, SpritePosition } from '../types/game';

const VALID_POS = new Set<SpritePosition>(['left', 'center', 'right']);
const VALID_FX = new Set<DialogueFx>(['jump', 'shake', 'blush', 'flash']);

function normalizePos(pos?: string): SpritePosition {
  if (pos && VALID_POS.has(pos as SpritePosition)) return pos as SpritePosition;
  return 'center';
}

function normalizeFx(fx?: string): DialogueFx | undefined {
  if (fx && VALID_FX.has(fx as DialogueFx)) return fx as DialogueFx;
  return undefined;
}

export function parseGalScript(lines: string[]): ParsedScriptLine[] {
  const parsed: ParsedScriptLine[] = [];

  for (const rawLine of lines || []) {
    const line = String(rawLine ?? '').trim();
    if (!line) continue;

    if (line.startsWith('@bg ')) {
      const parts = line.split(/\s+/);
      if (parts[1]) parsed.push({ kind: 'bg', bgId: parts[1] });
      continue;
    }

    if (line.startsWith('@cg ')) {
      const target = line.slice(4).trim();
      parsed.push({ kind: 'cg', cgId: target === 'off' || target === 'none' ? null : target });
      continue;
    }

    if (line.startsWith('@bgm ')) {
      const target = line.slice(5).trim();
      parsed.push({ kind: 'bgm', bgmId: target === 'stop' || target === 'off' || target === 'none' ? null : target });
      continue;
    }

    if (line.startsWith('@sfx ')) {
      const target = line.slice(5).trim();
      if (target) parsed.push({ kind: 'sfx', sfxId: target });
      continue;
    }

    if (line.startsWith('@show ')) {
      const [, charId, pos, exprId] = line.split(/\s+/);
      if (charId) {
        parsed.push({
          kind: 'show',
          charId,
          position: normalizePos(pos),
          exprId: exprId || 'normal',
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
          position: normalizePos(pos),
          exprId: exprId || undefined,
        });
      }
      continue;
    }

    if (line.startsWith('@hide ')) {
      const [, charId] = line.split(/\s+/);
      if (charId) parsed.push({ kind: 'hide', charId });
      continue;
    }

    // [narrator]Text
    const narratorMatch = line.match(/^\[narrator\](.*)$/i);
    if (narratorMatch) {
      parsed.push({ kind: 'narrator', text: narratorMatch[1].trim() });
      continue;
    }

    // [npc|Display Name][fx?]Text
    const npcMatch = line.match(/^\[([^\]|]+)\|([^\]]+)\](?:\[([^\]]+)\])?(.*)$/);
    if (npcMatch) {
      parsed.push({
        kind: 'npc',
        npcId: npcMatch[1].trim(),
        displayName: npcMatch[2].trim(),
        fx: normalizeFx(npcMatch[3]?.trim()),
        text: npcMatch[4].trim(),
      });
      continue;
    }

    // [charId][exprId][fx?]Text
    const dlgMatch = line.match(/^\[([^\]]+)\]\[([^\]]+)\](?:\[([^\]]+)\])?(.*)$/);
    if (dlgMatch) {
      parsed.push({
        kind: 'dialogue',
        charId: dlgMatch[1].trim(),
        exprId: dlgMatch[2].trim(),
        fx: normalizeFx(dlgMatch[3]?.trim()),
        text: dlgMatch[4].trim(),
      });
      continue;
    }

    // Fallback: treat plain line as narrator text
    parsed.push({ kind: 'narrator', text: line });
  }

  return parsed;
}
