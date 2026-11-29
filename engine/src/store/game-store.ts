import type {
  EngineSettings,
  GameConfig,
  GameState,
  ParsedScriptLine,
  SaveSlot,
  StageSprite,
  StateDelta,
} from '../types/game';
import { parseGalScript } from '../parser/gal-script-parser';

export const DEFAULT_SETTINGS: EngineSettings = {
  textSpeed: 42,
  autoPlay: false,
  autoDelayMs: 2400,
  playMode: 'gal',
  bgmVolume: 0.45,
  sfxVolume: 0.55,
  muted: false,
  customPackUrl: '',
  ai: {
    apiSources: [],
    tiers: {
      large: { mode: 'tavern' },
      medium: { mode: 'tavern' },
      small: { mode: 'tavern' },
    },
    responseFixerEnabled: true,
  },
};

export function loadSettings(slug: string): EngineSettings {
  try {
    const raw = localStorage.getItem(`ctg-settings::${slug}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<EngineSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        ai: {
          ...DEFAULT_SETTINGS.ai,
          ...(parsed.ai || {}),
          tiers: {
            ...DEFAULT_SETTINGS.ai.tiers,
            ...(parsed.ai?.tiers || {}),
          },
          apiSources: Array.isArray(parsed.ai?.apiSources) ? parsed.ai.apiSources : [],
        },
      };
    }
  } catch {
    // ignore
  }
  return {
    ...DEFAULT_SETTINGS,
    ai: {
      ...DEFAULT_SETTINGS.ai,
      tiers: { ...DEFAULT_SETTINGS.ai.tiers },
      apiSources: [],
    },
  };
}

export function saveSettings(slug: string, settings: EngineSettings): void {
  try {
    localStorage.setItem(`ctg-settings::${slug}`, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadSaveSlots(slug: string): SaveSlot[] {
  try {
    const raw = localStorage.getItem(`ctg-saves::${slug}`);
    if (raw) return JSON.parse(raw) as SaveSlot[];
  } catch {
    // ignore
  }
  return [];
}

export function writeSaveSlots(slug: string, slots: SaveSlot[]): void {
  try {
    localStorage.setItem(`ctg-saves::${slug}`, JSON.stringify(slots));
  } catch {
    // ignore
  }
}

export function createInitialGameState(config: GameConfig): GameState {
  const stats: Record<string, number> = {};
  for (const s of config.stats || []) {
    stats[s.id] = s.initial ?? s.min ?? 0;
  }
  const affection: Record<string, number> = {};
  for (const c of config.characters || []) {
    affection[c.id] = c.initialAffection ?? 20;
  }

  const parsedOpening = parseGalScript(config.opening?.script || []);
  const firstBg =
    parsedOpening.find((l): l is Extract<ParsedScriptLine, { kind: 'bg' }> => l.kind === 'bg')?.bgId ||
    config.locations[0]?.defaultBg ||
    Object.keys(config.assets.backgrounds || {})[0] ||
    '';

  const firstDialogueIdx = findNextDisplayableIndex(parsedOpening, -1);
  const stage = computeStageAt(parsedOpening, firstDialogueIdx, firstBg, null, {});

  const initMod = config.initialModuleData || {};

  return {
    screen: 'title',
    playMode: 'gal',
    day: 1,
    timeLabel: config.opening?.timeLabel || 'Day 01 · Morning',
    locationId: config.opening?.locationId || config.locations[0]?.id || '',
    chapterId: config.storyArc?.chapters[0]?.id || 'ch1',
    endingId: null,
    sceneTitle: config.opening?.sceneTitle || config.storyArc?.chapters[0]?.title || config.meta.title,
    currentBgId: stage.bgId,
    currentCgId: stage.cgId,
    sprites: stage.sprites,
    scriptLines: parsedOpening,
    scriptIndex: firstDialogueIdx,
    proseText: '',
    choices: config.opening?.choices || [],
    stats,
    affection,
    flags: [],
    backlog: [],
    recentSummaries: config.opening?.summary ? [config.opening.summary] : [],
    memory: [],
    turnCount: 0,
    moduleData: {
      smsThreads: initMod.smsThreads || {},
      socialPosts: initMod.socialPosts || [],
      scheduleSlots: initMod.scheduleSlots || [],
      morningReport: initMod.morningReport || {
        headline: `${config.meta.title} · 晨间简报`,
        weather: '晴朗微风 · 21°C',
        rumor: '今天似乎会有意想不到的相遇。',
        notes: [],
      },
      items: initMod.items || [],
    },
  };
}

export function isDisplayableLine(line?: ParsedScriptLine): boolean {
  if (!line) return false;
  return line.kind === 'dialogue' || line.kind === 'npc' || line.kind === 'narrator';
}

export function findNextDisplayableIndex(lines: ParsedScriptLine[], fromIdx: number): number {
  for (let i = fromIdx + 1; i < lines.length; i++) {
    if (isDisplayableLine(lines[i])) return i;
  }
  return lines.length;
}

export function computeStageAt(
  lines: ParsedScriptLine[],
  upToIndex: number,
  initialBg: string,
  initialCg: string | null,
  initialSprites: Record<string, StageSprite>
): { bgId: string; cgId: string | null; sprites: Record<string, StageSprite> } {
  let bgId = initialBg;
  let cgId = initialCg;
  const sprites: Record<string, StageSprite> = {};
  for (const [k, v] of Object.entries(initialSprites)) {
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
      sprites[line.charId] = {
        charId: line.charId,
        position: line.position,
        exprId: line.exprId,
        fxTick: i,
      };
    } else if (line.kind === 'move') {
      const prev = sprites[line.charId];
      sprites[line.charId] = {
        charId: line.charId,
        position: line.position,
        exprId: line.exprId || prev?.exprId || 'normal',
        fxTick: i,
      };
    } else if (line.kind === 'hide') {
      delete sprites[line.charId];
    } else if (line.kind === 'dialogue') {
      const prev = sprites[line.charId];
      if (prev) {
        sprites[line.charId] = {
          ...prev,
          exprId: line.exprId || prev.exprId,
          fx: i === limit ? line.fx : undefined,
          fxTick: i,
        };
      } else {
        sprites[line.charId] = {
          charId: line.charId,
          position: 'center',
          exprId: line.exprId || 'normal',
          fx: i === limit ? line.fx : undefined,
          fxTick: i,
        };
      }
    }
  }

  return { bgId, cgId, sprites };
}

export function applyStateDelta(
  config: GameConfig,
  state: GameState,
  delta?: StateDelta
): Partial<GameState> {
  if (!delta) return {};
  const nextStats = { ...state.stats };
  if (delta.stats) {
    for (const [k, v] of Object.entries(delta.stats)) {
      if (typeof v !== 'number') continue;
      const def = config.stats.find((s) => s.id === k);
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

  let nextItems = state.moduleData.items;
  if (delta.items_gain?.length) {
    const existing = new Set(nextItems.map((i) => i.id));
    const additions = delta.items_gain
      .filter((it) => !existing.has(it.id))
      .map((it) => ({
        id: it.id,
        name: it.name,
        category: 'keepsake' as const,
        rarity: 'rare' as const,
        description: it.description,
        icon: it.icon,
      }));
    nextItems = [...nextItems, ...additions];
  }

  return {
    locationId: delta.location_id || state.locationId,
    timeLabel: delta.time_label || state.timeLabel,
    chapterId: delta.chapter_id || state.chapterId,
    endingId: delta.ending_id || state.endingId,
    stats: nextStats,
    affection: nextAffection,
    flags: nextFlags,
    moduleData: {
      ...state.moduleData,
      items: nextItems,
    },
  };
}
