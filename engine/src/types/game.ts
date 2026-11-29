export type ThemePresetId =
  | 'jp-sky-breeze'
  | 'jp-sakura-milk'
  | 'jp-sunlit-campus'
  | 'jp-parchment-light'
  | 'jp-moonlit-calm';

export type ModuleId = 'relationship' | 'phone' | 'schedule' | 'map' | 'inventory';

export interface ExpressionDef {
  id: string;
  label: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  title?: string;
  role?: string;
  themeColor?: string;
  appearance?: string;
  personality?: string;
  speechStyle?: string;
  background?: string;
  relationshipToPlayer?: string;
  initialAffection?: number;
  expressions: ExpressionDef[];
}

export interface LocationDef {
  id: string;
  name: string;
  description?: string;
  defaultBg?: string;
  mapX?: number; // percentage 0..100 on mapImage
  mapY?: number; // percentage 0..100 on mapImage
  tag?: string;
}

export interface StatDef {
  id: string;
  label: string;
  min?: number;
  max?: number;
  initial?: number;
  unit?: string;
  description?: string;
}

export interface ChapterDef {
  id: string;
  title: string;
  objective: string;
  summary?: string;
  keyEvents?: string[];
  cgTriggers?: string[];
  advanceCondition?: string;
}

export interface EndingDef {
  id: string;
  title: string;
  condition: string;
  description?: string;
}

export interface StoryArc {
  plotSource: 'fixed_plot' | 'user_approved_linear';
  premise?: string;
  chapters: ChapterDef[];
  endings?: EndingDef[];
}

export interface AssetsMap {
  titleBg?: string;
  mapImage?: string;
  backgrounds?: Record<string, string>;
  cgs?: Record<string, string>;
  sprites?: Record<string, Record<string, string>>;
  avatars?: Record<string, string>;
  chibi?: Record<string, string>;
  items?: Record<string, string>;
  ui?: Record<string, string>;
  audio?: {
    bgm?: Record<string, string>;
    sfx?: Record<string, string>;
  };
}

export interface GalChoice {
  id: string;
  text: string;
  tone?: 'warm' | 'bold' | 'curious' | 'cautious';
  hint?: string;
}

export interface WorldbookLiteEntry {
  keys: string[];
  comment: string;
  content: string;
  order: number;
}

export interface InitialModuleData {
  smsThreads?: Record<string, Array<{ sender: 'player' | 'char'; text: string; time: string }>>;
  socialPosts?: Array<{
    id: string;
    char_id: string;
    time: string;
    text: string;
    likes: number;
    comments: Array<{ char_id: string; text: string }>;
  }>;
  scheduleSlots?: Array<{
    id: string;
    time: string;
    title: string;
    location_id: string;
    participants: string[];
    preview: string;
    urgent?: boolean;
  }>;
  morningReport?: {
    headline: string;
    weather: string;
    rumor: string;
    notes: Array<{ sender: string; title: string; body: string }>;
  };
  items?: Array<{
    id: string;
    name: string;
    category: 'clue' | 'consumable' | 'keepsake' | 'equipment';
    rarity: 'common' | 'rare' | 'key';
    description: string;
    effect_hint?: string;
    icon?: string;
  }>;
}

export interface GameConfig {
  schemaVersion: number;
  slug: string;
  meta: {
    slug: string;
    title: string;
    subtitle?: string;
    genre: string;
    tone: string;
    creator?: string;
    tags?: string[];
  };
  themePreset: ThemePresetId;
  themeOverrides?: Partial<Record<string, string>>;
  protagonist: {
    name: string;
    description?: string;
  };
  world: {
    setting: string;
    rules?: string[];
    writingStyle?: string;
  };
  storyArc: StoryArc;
  enabledModules: ModuleId[];
  stats: StatDef[];
  characters: CharacterDef[];
  locations: LocationDef[];
  opening: {
    sceneTitle?: string;
    timeLabel?: string;
    locationId?: string;
    summary?: string;
    script: string[];
    choices: GalChoice[];
  };
  initialModuleData?: InitialModuleData;
  assets: AssetsMap;
  packManifestUrl: string;
  previewBgUrl?: string;
  worldbookEntries?: WorldbookLiteEntry[];
}

export interface PackManifest {
  schemaVersion: number;
  slug: string;
  title: string;
  version: string;
  zipFile: string;
  zipUrl: string;
  totalBytes: number;
  sha256: string;
  fileCount: number;
  assets: AssetsMap;
  files: Array<{ path: string; bytes: number; sha256: string }>;
}

export type SpritePosition = 'left' | 'center' | 'right';
export type DialogueFx = 'jump' | 'shake' | 'blush' | 'flash';

export type ParsedScriptLine =
  | { kind: 'bg'; bgId: string }
  | { kind: 'cg'; cgId: string | null }
  | { kind: 'bgm'; bgmId: string | null }
  | { kind: 'sfx'; sfxId: string }
  | { kind: 'show'; charId: string; position: SpritePosition; exprId: string }
  | { kind: 'move'; charId: string; position: SpritePosition; exprId?: string }
  | { kind: 'hide'; charId: string }
  | { kind: 'dialogue'; charId: string; exprId: string; fx?: DialogueFx; text: string }
  | { kind: 'npc'; npcId: string; displayName: string; fx?: DialogueFx; text: string }
  | { kind: 'narrator'; text: string };

export interface StageSprite {
  charId: string;
  position: SpritePosition;
  exprId: string;
  fx?: DialogueFx;
  fxTick: number;
}

export interface BacklogItem {
  id: string;
  speaker: string;
  charId?: string;
  text: string;
  timeLabel?: string;
}

export interface MemoryBlock {
  summary: string;
  facts: string[];
  hooks: Array<{ from: string; to: string; content: string; evidence: string }>;
  openLoops: string[];
}

export interface StateDelta {
  location_id?: string;
  time_label?: string;
  chapter_id?: string;
  ending_id?: string;
  stats?: Record<string, number>;
  affection?: Record<string, number>;
  flags_set?: string[];
  items_gain?: Array<{ id: string; name: string; description: string; icon?: string }>;
}

export interface GalTurnResult {
  mode: 'gal' | 'story';
  sceneTitle: string;
  summary: string;
  script?: string[];
  prose?: string;
  bgId?: string;
  featuredCharId?: string;
  featuredExprId?: string;
  choices: GalChoice[];
  stateDelta?: StateDelta;
  raw?: string;
}

export interface GameState {
  screen: 'title' | 'playing';
  playMode: 'gal' | 'story';
  day: number;
  timeLabel: string;
  locationId: string;
  chapterId: string;
  endingId: string | null;
  sceneTitle: string;
  currentBgId: string;
  currentCgId: string | null;
  sprites: Record<string, StageSprite>;
  scriptLines: ParsedScriptLine[];
  scriptIndex: number;
  proseText: string;
  choices: GalChoice[];
  stats: Record<string, number>;
  affection: Record<string, number>;
  flags: string[];
  backlog: BacklogItem[];
  recentSummaries: string[];
  memory: MemoryBlock[];
  turnCount: number;
  moduleData: Required<InitialModuleData>;
}

export interface SaveSlot {
  slotId: string;
  savedAt: string;
  title: string;
  timeLabel: string;
  chapterTitle: string;
  previewText: string;
  state: GameState;
}

export type ModelTier = 'large' | 'medium' | 'small';

export interface ApiSource {
  id: string;
  name: string;
  url: string;
  apiKey: string;
  models: string[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  errorMessage?: string;
}

export interface ModelTierBinding {
  mode: 'tavern' | 'custom';
  sourceId?: string;
  model?: string;
}

export interface AiRoutingConfig {
  apiSources: ApiSource[];
  tiers: Record<ModelTier, ModelTierBinding>;
  responseFixerEnabled: boolean;
}

export interface AiRequestLog {
  id: string;
  timestamp: string;
  modeTag: string;
  tier: ModelTier;
  modelLabel: string;
  status: 'ok' | 'repaired' | 'error';
  durationMs: number;
  rawPreview: string;
  error?: string;
}

export interface DeltaToast {
  id: string;
  label: string;
  tone: 'affection' | 'stat' | 'chapter' | 'item';
}

export interface EngineSettings {
  textSpeed: number; // chars per second
  autoPlay: boolean;
  autoDelayMs: number;
  playMode: 'gal' | 'story';
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
  customPackUrl: string;
  ai: AiRoutingConfig;
}
