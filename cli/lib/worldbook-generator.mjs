/**
 * Deterministically compiles a validated `galgame-blueprint.json` into
 * SillyTavern V3 character_book entries routed by `[TAG:*]` keywords.
 */

function makeEntry({
  id,
  comment,
  keys,
  content,
  order = 100,
  position = 1, // 1 = after_char, 4 = at_depth
  depth = 1,
  role = 0, // 0 = system
  enabled = true,
  constant = false,
}) {
  return {
    id,
    keys,
    secondary_keys: [],
    comment,
    content,
    constant,
    selective: true,
    insertion_order: order,
    enabled,
    position: position === 4 ? 'at_depth' : 'after_char',
    use_regex: false,
    extensions: {
      position,
      exclude_recursion: false,
      display_index: id,
      probability: 100,
      useProbability: true,
      depth,
      selectiveLogic: 0,
      group: '',
      group_override: false,
      group_weight: 100,
      prevent_recursion: false,
      delay_until_recursion: false,
      scan_depth: null,
      match_whole_words: null,
      use_group_scoring: false,
      case_sensitive: false,
      automation_id: '',
      role,
      vectorized: false,
      sticky: 0,
      cooldown: 0,
      delay: 0,
    },
  };
}

export function generateWorldbook(blueprint) {
  const entries = [];
  let nextId = 0;
  const push = (cfg) => {
    entries.push(makeEntry({ id: nextId++, ...cfg }));
  };

  // 1. Role wrapper markers
  push({
    comment: '=== 角色设定开始 ===',
    keys: ['[TAG:ROLE_DESC]'],
    order: 1,
    content: '<characters_context>\n以下为本次演出涉及的角色完整档案，请严格保持各角色的语气、习惯与立场一致：',
  });

  // 2. Individual character entries ([TAG:ROLE_<id>])
  blueprint.characters.forEach((char, idx) => {
    const exprList = (char.expressions || []).map((e) => e.id).join(', ');
    const lines = [
      `### ${char.id} - ${char.name}${char.title ? `（${char.title}）` : ''}`,
      char.role ? `- 定位：${char.role}` : null,
      char.appearance ? `- 外貌特征：${char.appearance}` : null,
      char.personality ? `- 性格特质：${char.personality}` : null,
      char.speechStyle ? `- 说话风格与口癖：${char.speechStyle}` : null,
      char.background ? `- 背景与秘密：${char.background}` : null,
      char.relationshipToPlayer ? `- 与主角初始关系：${char.relationshipToPlayer}` : null,
      exprList ? `- 可用立绘表情 ID：[${exprList}]` : null,
    ].filter(Boolean);

    push({
      comment: `角色 - ${char.name} (${char.id})`,
      keys: [`[TAG:ROLE_${char.id.toUpperCase()}]`],
      order: 2 + idx,
      content: lines.join('\n'),
    });
  });

  push({
    comment: '=== 角色设定结束 ===',
    keys: ['[TAG:ROLE_DESC]'],
    order: 30,
    content: '</characters_context>',
  });

  // 3. System Base: Worldview + Core Narrative + Tone + Stats + Arc overview
  const statDesc = (blueprint.stats || [])
    .map((s) => `- \`${s.id}\` (${s.label}): 范围 ${s.min ?? 0}~${s.max ?? 100}，初始 ${s.initial ?? 0}${s.description ? ` — ${s.description}` : ''}`)
    .join('\n');

  const locDesc = (blueprint.locations || [])
    .map((l) => `- \`${l.id}\` (${l.name}): ${l.description || ''}${l.defaultBg ? ` [默认背景: ${l.defaultBg}]` : ''}`)
    .join('\n');

  const arcOverview = blueprint.storyArc
    ? [
        `剧情模式：${blueprint.storyArc.plotSource === 'fixed_plot' ? '原卡固定主线' : '用户定稿线性主线'}`,
        blueprint.storyArc.premise ? `核心梗概：${blueprint.storyArc.premise}` : null,
        blueprint.storyArc.endings?.length
          ? `预定结局路线：\n${blueprint.storyArc.endings.map((e) => `  - \`${e.id}\` ${e.title}：${e.condition}`).join('\n')}`
          : null,
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  push({
    comment: '核心世界观与叙事基调',
    keys: ['[TAG:SYSTEM_BASE]'],
    order: 40,
    content: `<system_base>
## 作品信息
- 标题：${blueprint.meta.title}
- 题材：${blueprint.meta.genre}
- 叙事基调：${blueprint.meta.tone}
- 主角（玩家视角）：${blueprint.protagonist?.name || '{{user}}'}${blueprint.protagonist?.description ? ` — ${blueprint.protagonist.description}` : ''}

## 世界观设定
${blueprint.world.setting}

## 创作规则与底线
${(blueprint.world.rules || []).map((r) => `- ${r}`).join('\n') || '- 保持角色人设鲜明与情绪连贯，禁止出戏或替玩家越权做重大决定。'}

## 文风要求
${blueprint.world.writingStyle || '日式轻小说 / Galgame 视觉小说对话节奏，对白鲜活自然、情绪细腻，使用「」包裹中文引号。'}

${statDesc ? `## 核心数值体系\n${statDesc}\n` : ''}
${locDesc ? `## 场景地点索引\n${locDesc}\n` : ''}
${arcOverview ? `## 线性主线总纲\n${arcOverview}\n` : ''}
</system_base>`,
  });

  // 4. Per-Chapter Linear Guidance ([TAG:CHAPTER_<id>])
  if (blueprint.storyArc?.chapters?.length) {
    blueprint.storyArc.chapters.forEach((ch, idx) => {
      const chContent = [
        `<chapter_guidance id="${ch.id}" index="${idx + 1}">`,
        `## 第 ${idx + 1} 幕：${ch.title}`,
        `- 章节目标：${ch.objective}`,
        ch.summary ? `- 剧情走向：${ch.summary}` : null,
        ch.keyEvents?.length ? `- 必经事件/看点：\n${ch.keyEvents.map((ev) => `  * ${ev}`).join('\n')}` : null,
        ch.cgTriggers?.length ? `- 关键 CG 触发建议：${ch.cgTriggers.join('、')}` : null,
        ch.advanceCondition ? `- 推进至下一幕条件：${ch.advanceCondition}` : null,
        `</chapter_guidance>`,
      ]
        .filter(Boolean)
        .join('\n');

      push({
        comment: `线性章节 - 第${idx + 1}幕 ${ch.title}`,
        keys: [`[TAG:CHAPTER_${ch.id.toUpperCase()}]`],
        order: 60 + idx,
        content: chContent,
      });
    });
  }

  // 5. Core Mode: [TAG:MODE_GAL]
  push({
    comment: 'MODE_GAL - 视觉小说演出剧本协议',
    keys: ['[TAG:MODE_GAL]'],
    order: 200,
    position: 4,
    depth: 1,
    content: buildModeGalPrompt(blueprint),
  });

  // 6. Core Mode: [TAG:MODE_STORY]
  push({
    comment: 'MODE_STORY - 小说阅读模式协议',
    keys: ['[TAG:MODE_STORY]'],
    order: 205,
    position: 4,
    depth: 1,
    content: buildModeStoryPrompt(),
  });

  // 7. Core Mode: [TAG:MODE_COMPRESS]
  push({
    comment: 'MODE_COMPRESS - 剧情无损记忆压缩协议',
    keys: ['[TAG:MODE_COMPRESS]'],
    order: 210,
    position: 4,
    depth: 1,
    content: buildModeCompressPrompt(),
  });

  // 8. Genre-Adaptive Modules
  const enabled = new Set(blueprint.enabledModules || []);

  if (enabled.has('phone')) {
    push({
      comment: 'MODE_SMS - 手机私聊消息协议',
      keys: ['[TAG:MODE_SMS]'],
      order: 220,
      position: 4,
      depth: 1,
      content: buildModeSmsPrompt(),
    });
    push({
      comment: 'MODE_SOCIAL - 社交动态/朋友圈协议',
      keys: ['[TAG:MODE_SOCIAL]'],
      order: 221,
      position: 4,
      depth: 1,
      content: buildModeSocialPrompt(),
    });
  }

  if (enabled.has('schedule')) {
    push({
      comment: 'MODE_PLAN - 每日日程排期协议',
      keys: ['[TAG:MODE_PLAN]'],
      order: 230,
      position: 4,
      depth: 1,
      content: buildModePlanPrompt(),
    });
    push({
      comment: 'MODE_MORNING - 晨间简报/消息协议',
      keys: ['[TAG:MODE_MORNING]'],
      order: 231,
      position: 4,
      depth: 1,
      content: buildModeMorningPrompt(),
    });
  }

  if (enabled.has('inventory')) {
    push({
      comment: 'MODE_ITEM - 道具/线索生成协议',
      keys: ['[TAG:MODE_ITEM]'],
      order: 240,
      position: 4,
      depth: 1,
      content: buildModeItemPrompt(),
    });
  }

  // 9. Custom card-specific modes if authored by Narrative Architect
  for (const cm of blueprint.customModes || []) {
    push({
      comment: `MODE_${cm.tag.toUpperCase()} - ${cm.name}`,
      keys: [`[TAG:MODE_${cm.tag.toUpperCase()}]`],
      order: 260,
      position: 4,
      depth: 1,
      content: cm.prompt,
    });
  }

  return {
    name: `${blueprint.meta.title} - Galgame Worldbook`,
    description: `Auto-generated [TAG:*] routed worldbook for ${blueprint.meta.title}`,
    scan_depth: 4,
    token_budget: 8192,
    recursive_scanning: false,
    extensions: {},
    entries,
  };
}

function buildModeGalPrompt(blueprint) {
  const customStatKeys = (blueprint.stats || []).map((s) => `'${s.id}'`).join(' | ') || 'string';
  return `<mode_gal_guidance>
你的任务是编写下一幕 Galgame 视觉小说演出剧本。

## 核心规则
1. 严格读取上下文中的 \`<current_state>\`、\`<chapter_guidance>\` 与可用资产清单 \`<gal_assets>\`。
2. **输出规范（非常重要）**：整个回复有且仅有一个合法 JSON 对象，不要包含多余自然语言解释。
3. 中文台词内统一使用「」而非双引号，避免 JSON 转义混乱。
4. 只使用 \`<gal_assets>\` 中列出的背景 ID、角色 ID、表情 ID 与 CG ID；若无合适 CG 则不要调用 \`@cg\`。

## Galgame 剧本 DSL（\`script: string[]\` 每行一条指令或台词）
场面指令：
- \`@bg <bg_id>\` — 切换场景背景
- \`@show <char_id> <left|center|right> <expr_id>\` — 角色立绘入场（单人对话优先 \`center\`，双人对戏用 \`left\` / \`right\`）
- \`@move <char_id> <left|center|right> [expr_id]\` — 角色移位或切换表情
- \`@hide <char_id>\` — 角色退场
- \`@cg <cg_id|off>\` — 展示或关闭全屏事件 CG

台词与旁白：
- \`[<char_id>][<expr_id>]台词\` 或 \`[<char_id>][<expr_id>][<fx>]台词\`
- 动效 \`fx\` 可选：\`jump\`（轻快/兴奋）、\`shake\`（震惊/慌张/生气）、\`blush\`（害羞脸红）、\`flash\`（闪光/冲击）
- NPC 台词：\`[npc|路人称呼]台词\`
- 旁白与心理描写：\`[narrator]旁白文本\`

规则：
- 本幕开头先用 \`@bg\` 确认场景，说话的角色必须先 \`@show\` 入场。
- 每次回复建议输出 14~26 行节奏饱满、情绪细腻、互动自然的演出剧本。
- **严禁原地打转或拖沓水日常**：每一轮都必须围绕当前章节 \`objective\` 与 \`keyEvents\` 推进至少一个实质剧情节点、线索发现或人物关系变化；一旦满足 \`advanceCondition\`，必须果断在 \`state_delta.chapter_id\` 推进至下一幕，不得无意义滞留。
- **严禁过早跳章或草率完结**：每个章节至少充分展开 4~6 轮实质互动并完成该章 \`keyEvents\` 后，才允许在 \`state_delta.chapter_id\` 推进至下一幕；只有完成最终章高潮后才允许填写 \`ending_id\`。

## 严格 JSON 输出结构
\`\`\`typescript
interface GalResponse {
  thinking: string;
  self_check: {
    continuity: string;      // 简短英文自检：剧情承接与伏笔
    character_voice: string; // 简短英文自检：人设与情绪一致性
    chapter_pacing: string;  // 简短英文自检：是否贴合当前章节目标
  };
  content: {
    scene_title: string;     // 4~12字简短幕标题
    summary: string;         // 60~120字剧情摘要（供历史与记忆系统使用）
    script: string[];        // Galgame DSL 剧本数组
    choices: Array<{
      id: string;
      text: string;          // 玩家可选行动（提供 3 个有差异的选项；到达结局时可为空数组）
      tone?: 'warm' | 'bold' | 'curious' | 'cautious';
      hint?: string;         // 可选极短提示
    }>;
    state_delta?: {
      location_id?: string;
      time_label?: string;   // 如 "第 1 天 · 放学后 16:30"
      chapter_id?: string;   // 推进到下一幕时填写新章节 ID
      ending_id?: string;    // 仅达成预定结局时填写结局 ID
      stats?: Partial<Record<${customStatKeys}, number>>; // 数值增减量（delta）
      affection?: Record<string, number>; // 角色好感增减量，如 { "hikari": 5 }
      flags_set?: string[];  // 新增剧情标记
      items_gain?: Array<{ id: string; name: string; description: string; icon?: string }>;
    };
  };
}
\`\`\`
</mode_gal_guidance>`;
}

function buildModeStoryPrompt() {
  return `<mode_story_guidance>
你的任务是以轻小说阅读模式续写下一段剧情（与 Galgame 模式共享状态与分支结构）。
整个回复有且仅有一个合法 JSON 对象，中文引号使用「」。

\`\`\`typescript
interface StoryResponse {
  thinking: string;
  self_check: {
    continuity: string;
    character_voice: string;
    chapter_pacing: string;
  };
  content: {
    scene_title: string;
    summary: string;
    bg_id?: string;
    featured_char_id?: string;
    featured_expr_id?: string;
    prose: string; // 600~1200字轻小说正文，分段清晰
    choices: Array<{
      id: string;
      text: string;
      tone?: 'warm' | 'bold' | 'curious' | 'cautious';
    }>;
    state_delta?: {
      location_id?: string;
      time_label?: string;
      chapter_id?: string;
      ending_id?: string;
      stats?: Record<string, number>;
      affection?: Record<string, number>;
      flags_set?: string[];
    };
  };
}
\`\`\`
</mode_story_guidance>`;
}

function buildModeCompressPrompt() {
  return `<mode_compress_guidance>
对近期多幕剧情执行高信息密度无损记忆压缩，严禁编造原文未发生的事实。
必须保留：专有名词、重要数值/时间、承诺/交易/告白/伏笔（hooks）、未决事项（openLoops）、人物关系变动。
仅输出合法 JSON：

\`\`\`typescript
interface CompressResponse {
  thinking: string;
  content: {
    summary: string;
    facts: string[];
    hooks: Array<{ from: string; to: string; content: string; evidence: string }>;
    open_loops: string[];
    character_updates: Record<string, string>;
  };
}
\`\`\`
</mode_compress_guidance>`;
}

function buildModeSmsPrompt() {
  return `<mode_sms_guidance>
模拟真实手机私聊回复：短促、口语化、像真正发消息一样，可拆为 1~4 条气泡。不要写旁白或动作括号，尽量不用句号。
仅输出合法 JSON：

\`\`\`typescript
interface SmsResponse {
  thinking: string;
  content: {
    char_id: string;
    reply_time: string; // HH:mm
    messages: string[]; // 1~4 条真实口吻气泡
    affection_delta?: number;
  };
}
\`\`\`
</mode_sms_guidance>`;
}

function buildModeSocialPrompt() {
  return `<mode_social_guidance>
模拟角色在社交动态/朋友圈发布动态或评论回复，保持口语化与角色人设。
仅输出合法 JSON：

\`\`\`typescript
interface SocialResponse {
  thinking: string;
  content: {
    posts: Array<{
      id: string;
      char_id: string;
      time: string;
      text: string;
      likes: number;
      comments: Array<{ char_id: string; text: string }>;
    }>;
  };
}
\`\`\`
</mode_social_guidance>`;
}

function buildModePlanPrompt() {
  return `<mode_plan_guidance>
根据当前章节进度、角色状态与时间推进，生成今日 3~4 个时间段的日程排期与可参与事件。
仅输出合法 JSON：

\`\`\`typescript
interface PlanResponse {
  thinking: string;
  content: {
    day_title: string;
    slots: Array<{
      id: string;
      time: string;      // 如 "上午 08:30"
      title: string;
      location_id: string;
      participants: string[];
      preview: string;
      urgent?: boolean;
    }>;
  };
}
\`\`\`
</mode_plan_guidance>`;
}

function buildModeMorningPrompt() {
  return `<mode_morning_guidance>
生成新一天的晨间简报（天气、校园/城镇动态、角色留言或邮件），衔接昨日剧情细节。
仅输出合法 JSON：

\`\`\`typescript
interface MorningResponse {
  thinking: string;
  content: {
    headline: string;
    weather: string;
    rumor: string;
    notes: Array<{ sender: string; title: string; body: string }>;
  };
}
\`\`\`
</mode_morning_guidance>`;
}

function buildModeItemPrompt() {
  return `<mode_item_guidance>
根据当前探索或事件结果，生成符合世界观的道具或关键线索。
仅输出合法 JSON：

\`\`\`typescript
interface ItemResponse {
  thinking: string;
  content: {
    items: Array<{
      id: string;
      name: string;
      category: 'clue' | 'consumable' | 'keepsake' | 'equipment';
      rarity: 'common' | 'rare' | 'key';
      description: string;
      effect_hint?: string;
    }>;
  };
}
\`\`\`
</mode_item_guidance>`;
}
