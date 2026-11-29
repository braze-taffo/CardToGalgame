/**
 * Real SillyTavern / Tavern Helper Preset Inspector & Format-Guard Injector.
 * Uses `TavernHelper.getPreset('in_use')` and `TavernHelper.replacePreset('in_use', ...)`
 * to inject or cleanly withdraw an anti-format-drift JSON prompt into the user's
 * active preset without mutating any other user prompts.
 */

export const FORMAT_GUARD_ID = 'ctg-galgame-format-guard-v1';
export const FORMAT_GUARD_NAME = '<由角色卡注入>Galgame 防掉格式';

const FORMAT_GUARD_CONTENT = `[Card-to-Galgame Strict Output Protocol]
当输入包含 Galgame 模式指令（如 <mode_gal_guidance>、<mode_story_guidance>、<mode_sms_guidance>、<mode_plan_guidance>、<mode_compress_guidance>）时，你的唯一输出必须是一个完整、合法、可被 JSON.parse 直接解析的 JSON 对象。
- 严禁在 JSON 前后添加任何自然语言说明、寒暄、思考过程或未闭合标签。
- 中文对白内统一使用「」而非英文双引号，避免破坏 JSON 语法。
- 必须严格遵守当前章节目标、角色人设与 <gal_assets> 中列出的可用背景/立绘/表情 ID。`;

interface TavernPresetPrompt {
  id?: string;
  identifier?: string;
  name?: string;
  enabled?: boolean;
  role?: string;
  position?: { type?: string } | string;
  content?: string;
}

interface TavernPreset {
  prompts?: TavernPresetPrompt[];
  [k: string]: unknown;
}

interface TavernPresetHelper {
  getPreset?: (name: string) => TavernPreset | null;
  replacePreset?: (name: string, preset: TavernPreset) => Promise<void> | void;
  getTavernHelperVersion?: () => string;
}

function getHelper(): TavernPresetHelper | null {
  if (typeof window === 'undefined') return null;
  return (window.TavernHelper as unknown as TavernPresetHelper) || null;
}

function hasGuardEntry(preset: TavernPreset | null): boolean {
  const list = Array.isArray(preset?.prompts) ? preset.prompts : [];
  return list.some((p) => p.id === FORMAT_GUARD_ID || p.identifier === FORMAT_GUARD_ID);
}

export interface PreflightPresetStatus {
  helperAvailable: boolean;
  helperVersion: string | null;
  presetReadable: boolean;
  guardInjected: boolean;
}

export function inspectTavernPreset(): PreflightPresetStatus {
  const th = getHelper();
  if (!th) {
    return {
      helperAvailable: false,
      helperVersion: null,
      presetReadable: false,
      guardInjected: false,
    };
  }
  let helperVersion: string | null = null;
  try {
    helperVersion = th.getTavernHelperVersion?.()?.trim() || null;
  } catch {
    helperVersion = null;
  }
  let preset: TavernPreset | null = null;
  try {
    preset = th.getPreset?.('in_use') || null;
  } catch {
    preset = null;
  }
  return {
    helperAvailable: true,
    helperVersion,
    presetReadable: Boolean(preset && Array.isArray(preset.prompts)),
    guardInjected: hasGuardEntry(preset),
  };
}

export async function injectFormatGuardIntoPreset(): Promise<boolean> {
  const th = getHelper();
  if (!th?.getPreset || !th?.replacePreset) return false;
  const preset = th.getPreset('in_use');
  if (!preset || !Array.isArray(preset.prompts)) return false;
  if (hasGuardEntry(preset)) return true;

  const entry: TavernPresetPrompt = {
    id: FORMAT_GUARD_ID,
    identifier: FORMAT_GUARD_ID,
    name: FORMAT_GUARD_NAME,
    enabled: true,
    position: { type: 'relative' },
    role: 'user',
    content: FORMAT_GUARD_CONTENT,
  };
  await th.replacePreset('in_use', {
    ...preset,
    prompts: [...preset.prompts, entry],
  });
  return true;
}

export async function removeFormatGuardFromPreset(): Promise<boolean> {
  const th = getHelper();
  if (!th?.getPreset || !th?.replacePreset) return false;
  const preset = th.getPreset('in_use');
  if (!preset || !Array.isArray(preset.prompts)) return false;
  const filtered = preset.prompts.filter(
    (p) => p.id !== FORMAT_GUARD_ID && p.identifier !== FORMAT_GUARD_ID
  );
  if (filtered.length !== preset.prompts.length) {
    await th.replacePreset('in_use', { ...preset, prompts: filtered });
  }
  return true;
}
