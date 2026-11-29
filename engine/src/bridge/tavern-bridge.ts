import type {
  AiRequestLog,
  EngineSettings,
  GameConfig,
  GameState,
  ModelTier,
} from '../types/game';
import { extractJsonFromLlmOutput } from './json-repair';

export type RuntimeEnvironment = 'sillytavern' | 'standalone-api' | 'mock';

interface CustomApiPayload {
  apiurl: string;
  key?: string;
  model?: string;
  source?: string;
}

interface TavernHelperGlobal {
  generate?: (opts: {
    user_input: string;
    should_stream?: boolean;
    generation_id?: string;
    custom_api?: CustomApiPayload;
    injects?: Array<{
      role: string;
      content: string;
      position: string;
      depth?: number;
      should_scan?: boolean;
    }>;
    overrides?: {
      chat_history?: {
        prompts: Array<{ role: string; content: string }>;
      };
    };
  }) => Promise<string>;
  getCustomApiModels?: (opts: { apiurl: string; key?: string }) => Promise<string[]>;
  getPreset?: (name: string) => unknown;
  replacePreset?: (name: string, preset: unknown) => Promise<void> | void;
  getTavernHelperVersion?: () => string;
}

declare global {
  interface Window {
    TavernHelper?: TavernHelperGlobal;
    generate?: TavernHelperGlobal['generate'];
    __CARDTOGAME_CONFIG__?: GameConfig;
  }
}

export const MODE_TO_TIER: Record<string, ModelTier> = {
  '[TAG:MODE_GAL]': 'large',
  '[TAG:MODE_STORY]': 'large',
  '[TAG:MODE_PLAN]': 'medium',
  '[TAG:MODE_MORNING]': 'medium',
  '[TAG:MODE_ITEM]': 'medium',
  '[TAG:MODE_COMPRESS]': 'medium',
  '[TAG:MODE_SMS]': 'small',
  '[TAG:MODE_SOCIAL]': 'small',
};

export function getTierForMode(modeTag: string): ModelTier {
  return MODE_TO_TIER[modeTag] || 'large';
}

export function resolveTierEndpoint(
  settings: EngineSettings,
  tier: ModelTier
): { mode: 'tavern' | 'custom'; customApi?: CustomApiPayload; label: string } {
  const binding = settings.ai.tiers[tier];
  if (binding?.mode === 'custom' && binding.sourceId) {
    const src = settings.ai.apiSources.find((s) => s.id === binding.sourceId);
    if (src && src.url.trim()) {
      return {
        mode: 'custom',
        customApi: {
          apiurl: src.url.trim(),
          key: src.apiKey.trim() || undefined,
          model: binding.model?.trim() || src.models[0] || undefined,
        },
        label: `${src.name} / ${binding.model || src.models[0] || 'default'}`,
      };
    }
  }
  return { mode: 'tavern', label: '酒馆默认 API' };
}

export function detectRuntimeEnvironment(settings: EngineSettings, tier: ModelTier = 'large'): RuntimeEnvironment {
  if (typeof window !== 'undefined' && (window.TavernHelper?.generate || typeof window.generate === 'function')) {
    return 'sillytavern';
  }
  const resolved = resolveTierEndpoint(settings, tier);
  if (resolved.mode === 'custom' && resolved.customApi?.apiurl) {
    return 'standalone-api';
  }
  // Check if any tier has a valid custom API configured for standalone use
  for (const t of ['large', 'medium', 'small'] as ModelTier[]) {
    if (resolveTierEndpoint(settings, t).mode === 'custom') return 'standalone-api';
  }
  return 'mock';
}

export async function fetchApiSourceModels(apiurl: string, apiKey?: string): Promise<string[]> {
  const cleanUrl = apiurl.trim().replace(/\/+$/, '');
  if (!cleanUrl) throw new Error('请先填写 API Base URL');

  // Prefer TavernHelper's native CORS-free model fetcher inside SillyTavern
  if (typeof window !== 'undefined' && window.TavernHelper?.getCustomApiModels) {
    try {
      const list = await window.TavernHelper.getCustomApiModels({
        apiurl: cleanUrl,
        key: apiKey?.trim() || undefined,
      });
      if (Array.isArray(list) && list.length > 0) {
        return Array.from(new Set(list.map((m) => String(m).trim()).filter(Boolean)));
      }
    } catch {
      // Fallback to direct fetch below
    }
  }

  const endpoint = cleanUrl.endsWith('/models') ? cleanUrl : `${cleanUrl}/models`;
  const headers: Record<string, string> = {};
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
  const res = await fetch(endpoint, { headers });
  if (!res.ok) throw new Error(`拉取模型列表失败 (HTTP ${res.status})`);
  const json = (await res.json()) as { data?: Array<{ id?: string }>; models?: Array<string | { id?: string }> };
  const rawList = Array.isArray(json.data)
    ? json.data.map((m) => m.id || '')
    : Array.isArray(json.models)
      ? json.models.map((m) => (typeof m === 'string' ? m : m.id || ''))
      : [];
  const deduped = Array.from(new Set(rawList.map((m) => m.trim()).filter(Boolean)));
  if (deduped.length === 0) throw new Error('接口返回成功但未包含可用模型列表');
  return deduped;
}

export function buildStateContextBlock(config: GameConfig, state: GameState): string {
  const chapterIdx = Math.max(0, config.storyArc.chapters.findIndex((c) => c.id === state.chapterId));
  const chapter = config.storyArc.chapters[chapterIdx] || config.storyArc.chapters[0];
  const loc = config.locations.find((l) => l.id === state.locationId);
  const assetsSummary = {
    backgrounds: Object.keys(config.assets.backgrounds || {}),
    cgs: Object.keys(config.assets.cgs || {}),
    bgm: Object.keys(config.assets.audio?.bgm || {}),
    characters: config.characters.map((c) => ({
      id: c.id,
      name: c.name,
      expressions: c.expressions.map((e) => e.id),
    })),
  };

  return [
    '<current_state>',
    `时间：${state.timeLabel}（第 ${state.day} 天，已进行 ${state.turnCount} 轮）`,
    `当前地点：${loc ? `${loc.name} (${loc.id})` : state.locationId}`,
    `当前章节：第 ${chapterIdx + 1}/${config.storyArc.chapters.length} 幕 — ${chapter ? `${chapter.title} (${chapter.id})` : state.chapterId}`,
    chapter ? `本幕目标：${chapter.objective}` : null,
    chapter?.advanceCondition ? `进入下一幕条件：${chapter.advanceCondition}` : null,
    `核心数值：${JSON.stringify(state.stats)}`,
    `角色好感：${JSON.stringify(state.affection)}`,
    `已触发分支标记：${JSON.stringify(state.flags)}`,
    `已持有物品：${JSON.stringify(state.moduleData.items.map((i) => i.name))}`,
    state.memory.length ? `长期无损压缩记忆：${JSON.stringify(state.memory.slice(-4))}` : null,
    '</current_state>',
    '<gal_assets>',
    JSON.stringify(assetsSummary),
    '</gal_assets>',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildCleanStoryHistory(state: GameState): string {
  const summaryLines = state.recentSummaries.slice(-6).map((s, i) => `第${i + 1}段：${s}`);
  const recentDlg = state.backlog
    .slice(-14)
    .map((b) => `${b.speaker}：${b.text}`)
    .join('\n');
  return [
    summaryLines.length ? `<recent_summaries>\n${summaryLines.join('\n')}\n</recent_summaries>` : '',
    recentDlg ? `<recent_dialogue>\n${recentDlg}\n</recent_dialogue>` : '',
  ]
    .filter(Boolean)
    .join('\n\n') || '（游戏开场）';
}

function collectWorldbookPrompts(config: GameConfig, tags: string[]): string {
  const entries = config.worldbookEntries || [];
  const tagSet = new Set(tags);
  const matched = entries
    .filter((e) => e.keys.some((k) => tagSet.has(k)))
    .sort((a, b) => a.order - b.order);
  return matched.map((e) => e.content).join('\n\n');
}

async function callDirectOpenAi(
  customApi: CustomApiPayload,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const endpoint = customApi.apiurl.replace(/\/+$/, '') + '/chat/completions';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (customApi.key) headers.Authorization = `Bearer ${customApi.key}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: customApi.model || 'gpt-4o-mini',
      temperature: 0.8,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`API 请求失败 (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return json.choices?.[0]?.message?.content || '';
}

// Per-channel serialized promise queue to prevent concurrent SillyTavern
// `TavernHelper.generate` collisions (e.g., background 5-turn compression
// racing against the player's next turn on the same generation channel).
const channelQueues = new Map<string, Promise<unknown>>();

function enqueueOnChannel<T>(channelKey: string, task: () => Promise<T>): Promise<T> {
  const prev = channelQueues.get(channelKey) || Promise.resolve();
  const next = prev.then(task, task);
  const tail = next.then(
    () => undefined,
    () => undefined
  );
  channelQueues.set(channelKey, tail);
  return next;
}

async function runSingleCall(params: {
  config: GameConfig;
  settings: EngineSettings;
  tier: ModelTier;
  tags: string[];
  systemContext: string;
  cleanHistory: string;
  userAction: string;
}): Promise<{ raw: string; modelLabel: string; env: RuntimeEnvironment }> {
  const { config, settings, tier, tags, systemContext, cleanHistory, userAction } = params;
  const resolved = resolveTierEndpoint(settings, tier);
  const hasTavern =
    typeof window !== 'undefined' &&
    Boolean(window.TavernHelper?.generate || typeof window.generate === 'function');

  // Serialize requests sharing SillyTavern's single generation channel;
  // custom API tiers with distinct endpoints run on their own channel keys.
  const channelKey =
    hasTavern && resolved.mode === 'tavern'
      ? 'sillytavern-default'
      : `custom:${resolved.customApi?.apiurl || tier}:${resolved.customApi?.model || 'default'}`;

  return enqueueOnChannel(channelKey, async () => {
    if (hasTavern) {
      const genFn = window.TavernHelper?.generate || window.generate!;
      const generationId = `ctg-${tier}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const injects: Array<{
        role: string;
        content: string;
        position: string;
        depth?: number;
        should_scan?: boolean;
      }> = [
        {
          role: 'system',
          content: systemContext,
          position: 'in_chat',
          depth: 0,
          should_scan: false,
        },
      ];
      if (tags.length > 0) {
        injects.push({
          role: 'system',
          content: tags.join('\n'),
          position: 'none',
          depth: 0,
          should_scan: true,
        });
      }
      const raw = await genFn({
        user_input: `<player_input>\n${userAction}\n</player_input>`,
        should_stream: false,
        generation_id: generationId,
        custom_api: resolved.mode === 'custom' ? resolved.customApi : undefined,
        injects,
        overrides: {
          chat_history: {
            prompts: cleanHistory ? [{ role: 'user', content: cleanHistory }] : [],
          },
        },
      });
      return { raw: String(raw || ''), modelLabel: resolved.label, env: 'sillytavern' };
    }

    // Standalone browser mode: use selected tier's custom API or fallback to any configured tier
    let targetApi = resolved.customApi;
    let label = resolved.label;
    if (!targetApi) {
      for (const fallbackTier of ['large', 'medium', 'small'] as ModelTier[]) {
        const fb = resolveTierEndpoint(settings, fallbackTier);
        if (fb.customApi) {
          targetApi = fb.customApi;
          label = `${fb.label} (fallback)`;
          break;
        }
      }
    }
    if (!targetApi) throw new Error('MOCK_MODE_REQUIRED');

    const wbPrompt = tags.length > 0 ? collectWorldbookPrompts(config, tags) : '';
    const fullSystem = wbPrompt ? `${wbPrompt}\n\n${systemContext}` : systemContext;
    const userMsg = cleanHistory
      ? `${cleanHistory}\n\n<player_input>\n${userAction}\n</player_input>`
      : `<player_input>\n${userAction}\n</player_input>`;
    const raw = await callDirectOpenAi(targetApi, fullSystem, userMsg);
    return { raw, modelLabel: label, env: 'standalone-api' };
  });
}

export async function invokeTaggedMode<T>(params: {
  config: GameConfig;
  state: GameState;
  settings: EngineSettings;
  modeTag: string;
  tierOverride?: ModelTier;
  activeCharIds?: string[];
  userAction: string;
  formatGuardEnabled?: boolean;
  onLog?: (log: AiRequestLog) => void;
}): Promise<{ data: T; raw: string; env: RuntimeEnvironment; tier: ModelTier }> {
  const {
    config,
    state,
    settings,
    modeTag,
    tierOverride,
    userAction,
    formatGuardEnabled = true,
    onLog,
  } = params;

  const tier: ModelTier = tierOverride || getTierForMode(modeTag);
  const startedAt = performance.now();
  const charIds = params.activeCharIds?.length
    ? params.activeCharIds
    : config.characters.map((c) => c.id);

  // Strict per-tier context isolation:
  // - `MODE_COMPRESS` (medium tier) receives ONLY compression rules + recent summaries,
  //   NEVER full cast worldbook or raw dialogue history, preventing cross-tier pollution.
  // - `MODE_SMS` / `MODE_SOCIAL` (small tier) receives ONLY active character(s) + minimal state.
  // - `MODE_GAL` / `MODE_STORY` (large tier) receives full worldbook + chapter guidance + clean history.
  const isIsolatedCompress = modeTag === '[TAG:MODE_COMPRESS]';
  const tags = isIsolatedCompress
    ? ['[TAG:MODE_COMPRESS]']
    : [
        '[TAG:SYSTEM_BASE]',
        '[TAG:ROLE_DESC]',
        ...charIds.map((id) => `[TAG:ROLE_${id.toUpperCase()}]`),
        `[TAG:CHAPTER_${state.chapterId.toUpperCase()}]`,
        modeTag,
      ];

  const guardText = formatGuardEnabled
    ? '\n\n<strict_json_guard>\nCRITICAL: Output ONLY one valid, complete JSON object matching the schema. Do NOT output prose outside JSON. Use 「」 instead of double quotes inside Chinese strings.\n</strict_json_guard>'
    : '';
  const systemContext = isIsolatedCompress
    ? `You are a lossless story memory compressor. Read ONLY the provided summaries and return strict JSON.${guardText}`
    : `${buildStateContextBlock(config, state)}${guardText}`;
  const cleanHistory = isIsolatedCompress ? '' : buildCleanStoryHistory(state);

  let raw = '';
  let modelLabel = '';
  let env: RuntimeEnvironment = 'sillytavern';

  try {
    const res = await runSingleCall({
      config,
      settings,
      tier,
      tags,
      systemContext,
      cleanHistory,
      userAction,
    });
    raw = res.raw;
    modelLabel = res.modelLabel;
    env = res.env;

    try {
      const data = extractJsonFromLlmOutput<T>(raw);
      onLog?.({
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        modeTag,
        tier,
        modelLabel,
        status: 'ok',
        durationMs: Math.round(performance.now() - startedAt),
        rawPreview: raw.slice(0, 220),
      });
      return { data, raw, env, tier };
    } catch (parseErr) {
      // Automatic Small-Model JSON Fixer fallback!
      if (settings.ai.responseFixerEnabled && raw.trim()) {
        const repairRes = await runSingleCall({
          config,
          settings,
          tier: 'small',
          tags: [],
          systemContext:
            'You are a strict JSON repair tool. Fix the broken JSON below into ONE strictly valid JSON object without losing any dialogue, choices, or state fields. Output ONLY raw JSON.',
          cleanHistory: '',
          userAction: raw,
        });
        const repaired = extractJsonFromLlmOutput<T>(repairRes.raw);
        onLog?.({
          id: `${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
          modeTag,
          tier,
          modelLabel: `${modelLabel} → 小模型修复`,
          status: 'repaired',
          durationMs: Math.round(performance.now() - startedAt),
          rawPreview: repairRes.raw.slice(0, 220),
        });
        return { data: repaired, raw: repairRes.raw, env, tier };
      }
      throw parseErr;
    }
  } catch (err) {
    onLog?.({
      id: `${Date.now()}`,
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      modeTag,
      tier,
      modelLabel: modelLabel || tier,
      status: 'error',
      durationMs: Math.round(performance.now() - startedAt),
      rawPreview: raw.slice(0, 220),
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
