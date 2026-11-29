/**
 * Robust JSON extractor & light repair helper for LLM responses.
 *
 * Production lessons applied:
 *  1. Strips reasoning tags (`<think>...</think>`, `<reasoning>...</reasoning>`, `<thought>...</thought>`)
 *     so braces inside chain-of-thought never corrupt JSON extraction.
 *  2. Scans ALL balanced top-level `{ ... }` candidates while respecting JSON string literals
 *     and escapes, parsing from the LAST valid object backward (handles multi-block replies).
 *  3. Differentiates diagnostic failures (empty output vs. truncated unclosed braces vs. invalid JSON)
 *     for clear AI request logs and reliable Small-model repair triggering.
 */

function stripReasoningBlocks(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .trim();
}

function tryParseWithLightRepair<T>(candidate: string): T | null {
  const s = candidate.trim();
  if (!s) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    // Light repair: strip trailing commas before } or ]
    const repaired = s.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(repaired) as T;
    } catch {
      return null;
    }
  }
}

function extractBalancedJsonObjects(text: string): { objects: string[]; hasUnclosedBrace: boolean } {
  const objects: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}') {
      if (depth > 0) {
        depth--;
        if (depth === 0 && start !== -1) {
          objects.push(text.slice(start, i + 1));
          start = -1;
        }
      }
    }
  }

  return { objects, hasUnclosedBrace: depth > 0 || inString };
}

export function extractJsonFromLlmOutput<T = Record<string, unknown>>(raw: string): T {
  const original = (raw || '').trim();
  if (!original) throw new Error('模型返回内容为空（EMPTY_RESPONSE）');

  const cleaned = stripReasoningBlocks(original);
  if (!cleaned) throw new Error('模型仅输出了思考内容，缺少正文 JSON（EMPTY_AFTER_THINK）');

  // 1. Direct parse on cleaned output
  const direct = tryParseWithLightRepair<T>(cleaned);
  if (direct && typeof direct === 'object') return direct;

  // 2. Check all fenced ```json ... ``` blocks (prefer the last valid fenced block)
  const fenceMatches = Array.from(cleaned.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi));
  for (let i = fenceMatches.length - 1; i >= 0; i--) {
    const parsed = tryParseWithLightRepair<T>(fenceMatches[i][1]);
    if (parsed && typeof parsed === 'object') return parsed;
  }

  // 3. Scan all balanced top-level { ... } objects respecting quoted strings (prefer last valid)
  const { objects, hasUnclosedBrace } = extractBalancedJsonObjects(cleaned);
  for (let i = objects.length - 1; i >= 0; i--) {
    const parsed = tryParseWithLightRepair<T>(objects[i]);
    if (parsed && typeof parsed === 'object') return parsed;
  }

  if (hasUnclosedBrace) {
    throw new Error('模型输出疑似被截断，JSON 括号未闭合（TRUNCATED_JSON）');
  }
  throw new Error('未能从模型输出中提取有效 JSON 对象（INVALID_JSON）');
}
