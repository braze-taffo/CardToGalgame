import type { GameConfig, GameState, GalTurnResult } from '../types/game';

/**
 * Built-in local Mock driver so users without SillyTavern (and QA preview runs)
 * can immediately verify the full Galgame UI, transparent sprites, backgrounds,
 * choices, chapter progression, and all enabled genre modules.
 */
export function runMockGalTurn(
  config: GameConfig,
  state: GameState,
  userAction: string
): GalTurnResult {
  const lead = config.characters[0];
  const second = config.characters[1];
  const exprs = lead?.expressions || [{ id: 'normal', label: '常态' }];
  const pickExpr = (idx: number) => exprs[idx % exprs.length]?.id || 'normal';
  const loc = config.locations.find((l) => l.id === state.locationId) || config.locations[0];
  const bgIds = Object.keys(config.assets.backgrounds || {});
  const nextBg = loc?.defaultBg || bgIds[state.turnCount % Math.max(1, bgIds.length)] || state.currentBgId;
  const chapters = config.storyArc.chapters;
  const currentChIdx = Math.max(0, chapters.findIndex((c) => c.id === state.chapterId));
  const nextChapter = state.turnCount >= 2 && currentChIdx + 1 < chapters.length ? chapters[currentChIdx + 1] : null;
  const statKey = config.stats[0]?.id;

  const cleanAction = userAction.replace(/^「+|」+$/g, '');
  const summary = `在${loc?.name || '现场'}，玩家选择了「${cleanAction.slice(0, 26)}」，与${lead?.name || '角色'}进一步展开互动并推进了主线线索。`;
  const nextMinute = (40 + (state.turnCount + 1) * 12) % 60;
  const nextHour = 15 + Math.floor((40 + (state.turnCount + 1) * 12) / 60);
  const nextTimeLabel = `Day ${String(state.day).padStart(2, '0')} · ${String(nextHour).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`;

  if (state.playMode === 'story') {
    return {
      mode: 'story',
      sceneTitle: `${loc?.name || '晴空下'}的回响`,
      summary,
      bgId: nextBg,
      featuredCharId: lead?.id,
      featuredExprId: pickExpr(state.turnCount + 1),
      prose: `微风顺着半开的窗棂拂进来，空气里带着淡淡的晴日气息。\n\n听完你的话——「${cleanAction}」，${lead?.name || '她'}微微愣了一下，随即嘴角扬起一抹清浅的笑意。\n\n「真是拿你没办法呢……不过，如果现在出发的话，也许正好赶得上。」\n\n（当前运行在本地无酒馆 Mock 预览模式。导入 SillyTavern 或在右上角「设置」中填入 OpenAI 兼容接口后，这里将由真实大模型根据 [${config.meta.title}] 的世界书实时生成剧情。）`,
      choices: [
        { id: 'c1', text: `顺着${lead?.name || '对方'}的提议继续深入交谈`, tone: 'warm' },
        { id: 'c2', text: '留意周围细节，顺势推进当前章节目标', tone: 'curious' },
        { id: 'c3', text: '换个轻松的玩笑试探对方反应', tone: 'bold' },
      ],
      stateDelta: {
        time_label: nextTimeLabel,
        affection: lead ? { [lead.id]: 4 } : undefined,
        stats: statKey ? { [statKey]: 5 } : undefined,
        chapter_id: nextChapter?.id,
      },
    };
  }

  const script: string[] = [
    `@bg ${nextBg}`,
    ...(lead ? [`@show ${lead.id} ${second ? 'left' : 'center'} ${pickExpr(state.turnCount)}`] : []),
    ...(second ? [`@show ${second.id} right ${second.expressions[0]?.id || 'normal'}`] : []),
    `[narrator]你做出了决定：「${cleanAction}」。清风穿过${loc?.name || '眼前'}，光影轻轻晃动。`,
    ...(lead
      ? [
          `[${lead.id}][${pickExpr(state.turnCount + 1)}][jump]欸？真的要这样做吗——不过，既然是你提出来的，那我可就奉陪到底咯！`,
          `[${lead.id}][${pickExpr(state.turnCount + 2)}][blush]咳、我是说……正好接下来也有件事想拜托你一起去确认。`,
        ]
      : []),
    ...(second
      ? [`[${second.id}][${second.expressions[0]?.id || 'normal'}]你们两个动作快一点，再磨蹭下去天色就要变了。`]
      : []),
    '[narrator]（本地 Mock 预览模式：导入酒馆或在「设置」中连接模型 API 后将自动切换为真实 AI 实时演出。）',
  ];

  return {
    mode: 'gal',
    sceneTitle: nextChapter ? `进入：${nextChapter.title}` : `${loc?.name || '主舞台'} · 第 ${state.turnCount + 1} 幕`,
    summary,
    script,
    choices: [
      { id: 'c1', text: `微笑着答应${lead?.name || '她'}，一起前往下一步`, tone: 'warm' },
      { id: 'c2', text: '追问刚才提到的关键细节', tone: 'curious' },
      { id: 'c3', text: '故意逗一下对方，看看会露出什么表情', tone: 'bold' },
    ],
    stateDelta: {
      time_label: nextTimeLabel,
      affection: lead ? { [lead.id]: 5 } : undefined,
      stats: statKey ? { [statKey]: 6 } : undefined,
      chapter_id: nextChapter?.id,
    },
  };
}

export function runMockSmsReply(config: GameConfig, charId: string, text: string) {
  const char = config.characters.find((c) => c.id === charId);
  return {
    char_id: charId,
    reply_time: '16:42',
    messages: [
      `收到啦！「${text.slice(0, 18)}」这件事我刚也正想跟你说呢`,
      `${char?.name || '我'}待会儿就过去找你，先别乱跑哦~`,
    ],
    affection_delta: 2,
  };
}
