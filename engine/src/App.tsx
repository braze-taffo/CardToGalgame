import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Eye, Heart, Home, LogOut, MapPin, Maximize2, Package, Smartphone } from 'lucide-react';
import type {
  AiRequestLog,
  DeltaToast,
  EngineSettings,
  GameConfig,
  GameState,
  GalTurnResult,
  MemoryBlock,
  ModuleId,
  PackManifest,
  SaveSlot,
  ThemePresetId,
} from './types/game';
import { applyThemePreset } from './themes/presets';
import { AssetResolver } from './assets/asset-resolver';
import {
  clearCachedPack,
  getCachedPackMeta,
  loadCachedAssetUrls,
  type CachedPackMeta,
} from './assets/pack-cache';
import {
  downloadAndCacheRemotePack,
  fetchPackManifest,
  importLocalZipPack,
  type DownloadProgress,
} from './assets/pack-downloader';
import {
  applyStateDelta,
  computeStageAt,
  createInitialGameState,
  findNextDisplayableIndex,
  loadSaveSlots,
  loadSettings,
  saveSettings,
  writeSaveSlots,
} from './store/game-store';
import { parseGalScript } from './parser/gal-script-parser';
import { audioManager } from './audio/audio-manager';
import { detectRuntimeEnvironment, invokeTaggedMode } from './bridge/tavern-bridge';
import {
  injectFormatGuardIntoPreset,
  inspectTavernPreset,
  removeFormatGuardFromPreset,
  type PreflightPresetStatus,
} from './bridge/preset-guard';
import { runMockGalTurn, runMockSmsReply } from './bridge/mock-bridge';
import {
  applyPreviewIframeSizing,
  enterWideMode,
  exitBrowserFullscreen,
  exitWideMode,
  isInBrowserFullscreen,
  isTouchMobile,
  requestBrowserFullscreen,
} from './bridge/wide-mode';
import { LauncherCard } from './core/LauncherCard';
import { OrientationBlocker } from './core/OrientationBlocker';
import { FullscreenPromptModal } from './core/FullscreenPromptModal';
import { PackDownloadOverlay } from './core/PackDownloadOverlay';
import { TitleScreen } from './core/TitleScreen';
import { GalStage } from './core/GalStage';
import { DialogueBox } from './core/DialogueBox';
import { ChoiceOverlay } from './core/ChoiceOverlay';
import { BacklogModal, SaveLoadModal, SettingsModal } from './core/Modals';
import { RelationshipPanel } from './modules/RelationshipPanel';
import { PhonePanel } from './modules/PhonePanel';
import { SchedulePanel } from './modules/SchedulePanel';
import { MapPanel } from './modules/MapPanel';
import { InventoryPanel } from './modules/InventoryPanel';

const FALLBACK_CONFIG: GameConfig = {
  schemaVersion: 1,
  slug: 'dev-preview',
  meta: {
    slug: 'dev-preview',
    title: '晴空与海风的约定',
    subtitle: 'Galgame Engine Dev Preview',
    genre: '校园恋爱 · 清快日常',
    tone: '清快明亮',
  },
  themePreset: 'jp-sky-breeze',
  protagonist: { name: '主角' },
  world: { setting: '海滨小镇学园' },
  storyArc: {
    plotSource: 'user_approved_linear',
    premise: '四月的海风吹过教室窗台，一段关于晴空、旧社团与未完约定的物语悄然开始。',
    chapters: [{ id: 'ch1', title: '海风吹过的教室', objective: '与苍空一起整理天台旧社团' }],
  },
  enabledModules: ['relationship', 'phone', 'schedule', 'map', 'inventory'],
  stats: [{ id: 'bond', label: '默契值', min: 0, max: 100, initial: 25 }],
  characters: [
    {
      id: 'aoi',
      name: '苍空',
      title: '天文社代理部长',
      personality: '温柔清朗、偶尔有点小迷糊的同班女生。',
      initialAffection: 35,
      expressions: [{ id: 'normal', label: '微笑' }],
    },
  ],
  locations: [{ id: 'classroom', name: '临海教室', defaultBg: 'classroom', mapX: 45, mapY: 50 }],
  opening: {
    sceneTitle: '海风吹过的教室',
    timeLabel: 'Day 01 · 08:20',
    locationId: 'classroom',
    script: [
      '@bg classroom',
      '@show aoi center normal',
      '[aoi][normal]从这里看过去，今天的海面也离我们好近呢。',
    ],
    choices: [
      { id: 'c1', text: '「一起去天台吹吹风吧」', tone: 'warm' },
      { id: 'c2', text: '「社团招新的事准备得怎么样了？」', tone: 'curious' },
    ],
  },
  assets: {},
  packManifestUrl: './pack-manifest.json',
};

const MODULE_META: Record<ModuleId, { label: string; icon: React.ReactNode }> = {
  relationship: { label: '羁绊', icon: <Heart className="w-3.5 h-3.5" /> },
  phone: { label: '手机', icon: <Smartphone className="w-3.5 h-3.5" /> },
  schedule: { label: '日程', icon: <Calendar className="w-3.5 h-3.5" /> },
  map: { label: '地图', icon: <MapPin className="w-3.5 h-3.5" /> },
  inventory: { label: '背包', icon: <Package className="w-3.5 h-3.5" /> },
};

export const App: React.FC = () => {
  const config: GameConfig = window.__CARDTOGAME_CONFIG__ || FALLBACK_CONFIG;
  const [settings, setSettings] = useState<EngineSettings>(() => loadSettings(config.slug));
  const [themePreset, setThemePreset] = useState<ThemePresetId>(config.themePreset || 'jp-sky-breeze');

  // Fullscreen launcher, preset guard & orientation lifecycle
  const [hasEntered, setHasEntered] = useState(false);
  const [formatGuardEnabled, setFormatGuardEnabled] = useState(true);
  const [presetStatus, setPresetStatus] = useState<PreflightPresetStatus>(() => inspectTavernPreset());
  const [presetBusy, setPresetBusy] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'ai' | 'pack'>('general');
  const [aiLogs, setAiLogs] = useState<AiRequestLog[]>([]);
  const [deltaToasts, setDeltaToasts] = useState<DeltaToast[]>([]);
  const [lastFailedAction, setLastFailedAction] = useState<string | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth * 1.05 : false
  );
  const [allowPortrait, setAllowPortrait] = useState(false);
  const [dismissedFsPrompt, setDismissedFsPrompt] = useState(false);

  // Remote asset pack state
  const [packReady, setPackReady] = useState(false);
  const [packManifest, setPackManifest] = useState<PackManifest | null>(null);
  const [cachedMeta, setCachedMeta] = useState<CachedPackMeta | null>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress>({
    phase: 'checking',
    loadedBytes: 0,
    totalBytes: 0,
    speedBps: 0,
    message: '正在检查本地 IndexedDB 资产包缓存…',
  });

  // Game state & modals
  const [state, setState] = useState<GameState>(() => createInitialGameState(config));
  const [saves, setSaves] = useState<SaveSlot[]>(() => loadSaveSlots(config.slug));
  const [activeModal, setActiveModal] = useState<'none' | 'backlog' | 'save' | 'load' | 'settings'>('none');
  const [activeModule, setActiveModule] = useState<ModuleId | null>(null);
  const [hideUi, setHideUi] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [flashTick, setFlashTick] = useState(0);

  const resolver = useMemo(() => new AssetResolver(config.assets, assetUrls), [config.assets, assetUrls]);
  const env = detectRuntimeEnvironment(settings);

  useEffect(() => {
    document.title = config.meta.title;
    applyThemePreset(themePreset, config.themeOverrides);
  }, [themePreset, config.meta.title, config.themeOverrides]);

  useEffect(() => {
    audioManager.setVolumes(settings.bgmVolume, settings.sfxVolume, settings.muted);
  }, [settings.bgmVolume, settings.sfxVolume, settings.muted]);

  // Track device orientation changes while inside fullscreen game
  useEffect(() => {
    const updateOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth * 1.05;
      setIsPortrait(portrait);
      if (!portrait) setAllowPortrait(false);
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  // Size iframe neatly for Launcher Card on mount, and fully clean up on unmount
  useEffect(() => {
    applyPreviewIframeSizing(540);
    return () => {
      exitWideMode(false);
    };
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (isInBrowserFullscreen()) {
      exitBrowserFullscreen();
    } else {
      requestBrowserFullscreen();
    }
  }, []);

  const handleExitToTavern = useCallback(() => {
    audioManager.stopBgm();
    exitWideMode();
    setHasEntered(false);
    setActiveModule(null);
    setActiveModal('none');
  }, []);

  const hydrateFromCache = useCallback(async () => {
    const urls = await loadCachedAssetUrls(config.slug);
    const meta = await getCachedPackMeta(config.slug);
    setAssetUrls(urls);
    setCachedMeta(meta);
    setPackReady(true);
  }, [config.slug]);

  const startRemoteDownload = useCallback(
    async (manifestToUse: PackManifest | null, urlOverride?: string) => {
      try {
        let m = manifestToUse;
        if (!m) {
          m = await fetchPackManifest(config.packManifestUrl);
          setPackManifest(m);
        }
        await downloadAndCacheRemotePack(m, urlOverride || settings.customPackUrl || null, setDownloadProgress);
        await hydrateFromCache();
      } catch (err) {
        setDownloadProgress({
          phase: 'error',
          loadedBytes: 0,
          totalBytes: manifestToUse?.totalBytes || 0,
          speedBps: 0,
          message: err instanceof Error ? err.message : '远程资产包下载失败',
        });
      }
    },
    [config.packManifestUrl, settings.customPackUrl, hydrateFromCache]
  );

  // Preflight check on mount: read IndexedDB meta + fetch remote manifest (do NOT download zip until Enter!)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const localMeta = await getCachedPackMeta(config.slug);
        if (!cancelled && localMeta) setCachedMeta(localMeta);

        let remoteManifest: PackManifest | null = null;
        try {
          remoteManifest = await fetchPackManifest(config.packManifestUrl);
          if (!cancelled) {
            setPackManifest(remoteManifest);
            setManifestError(null);
          }
        } catch (err) {
          if (!cancelled) {
            setManifestError(err instanceof Error ? err.message : '远程清单不可达');
          }
          if (localMeta && !cancelled) {
            await hydrateFromCache();
            return;
          }
          if (!cancelled) {
            setDownloadProgress({
              phase: 'error',
              loadedBytes: 0,
              totalBytes: 0,
              speedBps: 0,
              message: '未能连接到远程资源包清单（可直接导入本地 .zip 或跳过进入预览）',
            });
          }
          return;
        }

        if (cancelled) return;
        const isUpToDate =
          localMeta &&
          remoteManifest &&
          localMeta.sha256 === remoteManifest.sha256 &&
          localMeta.version === remoteManifest.version;

        if (isUpToDate) {
          await hydrateFromCache();
        }
      } catch (err) {
        if (!cancelled) {
          setManifestError(err instanceof Error ? err.message : '初始化资源包失败');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [config.slug, config.packManifestUrl, hydrateFromCache]);

  // Trigger remote zip download automatically once user clicks "进入全屏游戏"
  const handleEnterGame = useCallback(() => {
    enterWideMode();
    setHasEntered(true);
    requestAnimationFrame(() => {
      setIsPortrait(window.innerHeight > window.innerWidth * 1.05);
    });
    if (!packReady && packManifest && downloadProgress.phase === 'checking') {
      startRemoteDownload(packManifest);
    }
  }, [packReady, packManifest, downloadProgress.phase, startRemoteDownload]);

  const handleImportLocalZip = async (file: File) => {
    setPackReady(false);
    try {
      await importLocalZipPack(config.slug, file, setDownloadProgress);
      await hydrateFromCache();
      setActiveModal('none');
    } catch (err) {
      setDownloadProgress({
        phase: 'error',
        loadedBytes: 0,
        totalBytes: file.size,
        speedBps: 0,
        message: err instanceof Error ? err.message : '解压本地资源包失败',
      });
    }
  };

  const updateSettings = (patch: Partial<EngineSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(config.slug, next);
      return next;
    });
  };

  const currentLine = state.scriptLines[state.scriptIndex];
  const nextDisplayableIdx = findNextDisplayableIndex(state.scriptLines, state.scriptIndex);
  const hasNextLine = state.playMode === 'gal' && nextDisplayableIdx < state.scriptLines.length;
  const showChoices =
    !isGenerating &&
    !state.endingId &&
    state.choices.length > 0 &&
    (state.playMode === 'story' || !hasNextLine);

  const persistAutoSave = useCallback(
    (nextState: GameState) => {
      const ch = config.storyArc.chapters.find((c) => c.id === nextState.chapterId);
      const autoSlot: SaveSlot = {
        slotId: 'autosave',
        savedAt: new Date().toISOString(),
        title: nextState.sceneTitle,
        timeLabel: nextState.timeLabel,
        chapterTitle: ch?.title || nextState.sceneTitle,
        previewText: nextState.recentSummaries[nextState.recentSummaries.length - 1] || nextState.sceneTitle,
        state: nextState,
      };
      setSaves((prev) => {
        const next = [autoSlot, ...prev.filter((s) => s.slotId !== 'autosave')];
        writeSaveSlots(config.slug, next);
        return next;
      });
    },
    [config.slug, config.storyArc.chapters]
  );

  const handleAdvanceLine = useCallback(() => {
    audioManager.playSfx('click', resolver);
    setState((prev) => {
      const nxt = findNextDisplayableIndex(prev.scriptLines, prev.scriptIndex);
      if (nxt >= prev.scriptLines.length) return prev;
      // Trigger any @bgm / @sfx commands sitting between previous and next dialogue lines
      for (let i = prev.scriptIndex + 1; i <= nxt; i++) {
        const cmd = prev.scriptLines[i];
        if (cmd?.kind === 'bgm') audioManager.playBgm(cmd.bgmId, resolver);
        if (cmd?.kind === 'sfx') audioManager.playSfx(cmd.sfxId, resolver);
      }
      const stage = computeStageAt(prev.scriptLines, nxt, prev.currentBgId, prev.currentCgId, prev.sprites);
      const line = prev.scriptLines[nxt];
      if (line?.kind === 'dialogue' && line.fx === 'flash') {
        setFlashTick((t) => t + 1);
      }
      const speaker =
        line?.kind === 'dialogue'
          ? config.characters.find((c) => c.id === line.charId)?.name || line.charId
          : line?.kind === 'npc'
            ? line.displayName
            : '旁白';
      const backlog =
        line && (line.kind === 'dialogue' || line.kind === 'npc' || line.kind === 'narrator')
          ? [
              ...prev.backlog.slice(-120),
              {
                id: `${Date.now()}-${nxt}`,
                speaker,
                charId: line.kind === 'dialogue' ? line.charId : undefined,
                text: line.text,
                timeLabel: prev.timeLabel,
              },
            ]
          : prev.backlog;

      return {
        ...prev,
        scriptIndex: nxt,
        currentBgId: stage.bgId,
        currentCgId: stage.cgId,
        sprites: stage.sprites,
        backlog,
      };
    });
  }, [config.characters, resolver]);

  const applyTurnResult = useCallback(
    (result: GalTurnResult, playerAction: string) => {
      setState((prev) => {
        const deltaPatch = applyStateDelta(config, prev, result.stateDelta);
        const nextTurn = prev.turnCount + 1;
        const nextSummaries = result.summary
          ? [...prev.recentSummaries.slice(-12), result.summary]
          : prev.recentSummaries;

        if (result.mode === 'story') {
          const nextState: GameState = {
            ...prev,
            ...deltaPatch,
            sceneTitle: result.sceneTitle || prev.sceneTitle,
            currentBgId: result.bgId || prev.currentBgId,
            proseText: result.prose || '',
            choices: result.choices || [],
            recentSummaries: nextSummaries,
            turnCount: nextTurn,
            backlog: [
              ...prev.backlog.slice(-120),
              { id: `${Date.now()}-p`, speaker: config.protagonist.name, text: playerAction, timeLabel: prev.timeLabel },
              { id: `${Date.now()}-s`, speaker: result.sceneTitle, text: result.summary || (result.prose || '').slice(0, 120), timeLabel: deltaPatch.timeLabel || prev.timeLabel },
            ],
          };
          persistAutoSave(nextState);
          return nextState;
        }

        const parsed = parseGalScript(result.script || []);
        const firstIdx = findNextDisplayableIndex(parsed, -1);
        const stage = computeStageAt(parsed, firstIdx, prev.currentBgId, prev.currentCgId, prev.sprites);
        const firstLine = parsed[firstIdx];
        const firstSpeaker =
          firstLine?.kind === 'dialogue'
            ? config.characters.find((c) => c.id === firstLine.charId)?.name || firstLine.charId
            : firstLine?.kind === 'npc'
              ? firstLine.displayName
              : '旁白';

        const nextState: GameState = {
          ...prev,
          ...deltaPatch,
          sceneTitle: result.sceneTitle || prev.sceneTitle,
          currentBgId: stage.bgId,
          currentCgId: stage.cgId,
          sprites: stage.sprites,
          scriptLines: parsed,
          scriptIndex: firstIdx,
          choices: result.choices || [],
          recentSummaries: nextSummaries,
          turnCount: nextTurn,
          backlog: [
            ...prev.backlog.slice(-120),
            { id: `${Date.now()}-p`, speaker: config.protagonist.name, text: `选择：${playerAction}`, timeLabel: prev.timeLabel },
            ...(firstLine && (firstLine.kind === 'dialogue' || firstLine.kind === 'npc' || firstLine.kind === 'narrator')
              ? [{ id: `${Date.now()}-f`, speaker: firstSpeaker, text: firstLine.text, timeLabel: deltaPatch.timeLabel || prev.timeLabel }]
              : []),
          ],
        };
        persistAutoSave(nextState);
        return nextState;
      });
    },
    [config, persistAutoSave]
  );

  const pushAiLog = useCallback((log: AiRequestLog) => {
    setAiLogs((prev) => [log, ...prev].slice(0, 15));
  }, []);

  const showDeltaFeedback = useCallback(
    (delta?: GalTurnResult['stateDelta']) => {
      if (!delta) return;
      const items: DeltaToast[] = [];
      if (delta.affection) {
        for (const [cid, dv] of Object.entries(delta.affection)) {
          if (!dv) continue;
          const ch = config.characters.find((c) => c.id === cid);
          items.push({
            id: `aff-${cid}-${Date.now()}`,
            label: `${ch?.name || cid} 好感度 ${dv > 0 ? `+${dv}` : dv} ♥`,
            tone: 'affection',
          });
        }
      }
      if (delta.stats) {
        for (const [sid, dv] of Object.entries(delta.stats)) {
          if (!dv) continue;
          const st = config.stats.find((s) => s.id === sid);
          items.push({
            id: `st-${sid}-${Date.now()}`,
            label: `${st?.label || sid} ${dv > 0 ? `+${dv}` : dv}${st?.unit || ''}`,
            tone: 'stat',
          });
        }
      }
      if (delta.chapter_id && delta.chapter_id !== state.chapterId) {
        const ch = config.storyArc.chapters.find((c) => c.id === delta.chapter_id);
        items.push({
          id: `ch-${delta.chapter_id}-${Date.now()}`,
          label: `进入新章节：${ch?.title || delta.chapter_id}`,
          tone: 'chapter',
        });
        audioManager.playSfx('chapter', resolver);
      }
      if (delta.items_gain?.length) {
        for (const it of delta.items_gain) {
          items.push({
            id: `it-${it.id}-${Date.now()}`,
            label: `获得物品：${it.name}`,
            tone: 'item',
          });
        }
      }
      if (items.length > 0) {
        setDeltaToasts(items);
        window.setTimeout(() => setDeltaToasts([]), 3600);
      }
    },
    [config.characters, config.stats, config.storyArc.chapters, state.chapterId, resolver]
  );

  const handleTogglePresetGuard = useCallback(async () => {
    const status = inspectTavernPreset();
    if (!status.presetReadable) {
      setFormatGuardEnabled((v) => !v);
      return;
    }
    setPresetBusy(true);
    try {
      if (status.guardInjected) {
        await removeFormatGuardFromPreset();
      } else {
        await injectFormatGuardIntoPreset();
      }
      setPresetStatus(inspectTavernPreset());
    } catch (err) {
      setErrorToast(err instanceof Error ? err.message : '预设更新失败');
    } finally {
      setPresetBusy(false);
    }
  }, []);

  const handlePlayerAction = useCallback(
    async (actionText: string) => {
      audioManager.playSfx('choice', resolver);
      setIsGenerating(true);
      setErrorToast(null);
      setLastFailedAction(null);
      try {
        const runtime = detectRuntimeEnvironment(settings, 'large');
        if (runtime === 'mock') {
          await new Promise((r) => setTimeout(r, 420));
          const mockRes = runMockGalTurn(config, state, actionText);
          applyTurnResult(mockRes, actionText);
          showDeltaFeedback(mockRes.stateDelta);
          return;
        }

        const modeTag = state.playMode === 'story' ? '[TAG:MODE_STORY]' : '[TAG:MODE_GAL]';
        const { data } = await invokeTaggedMode<{ content: Record<string, unknown> }>({
          config,
          state,
          settings,
          modeTag,
          tierOverride: 'large',
          userAction: actionText,
          formatGuardEnabled,
          onLog: pushAiLog,
        });
        const c = (data?.content || data) as Record<string, unknown>;
        const res: GalTurnResult = {
          mode: state.playMode,
          sceneTitle: String(c.scene_title || state.sceneTitle),
          summary: String(c.summary || ''),
          script: Array.isArray(c.script) ? (c.script as string[]) : undefined,
          prose: typeof c.prose === 'string' ? c.prose : undefined,
          bgId: typeof c.bg_id === 'string' ? c.bg_id : undefined,
          choices: Array.isArray(c.choices) ? (c.choices as GalTurnResult['choices']) : [],
          stateDelta: (c.state_delta as GalTurnResult['stateDelta']) || undefined,
        };
        applyTurnResult(res, actionText);
        showDeltaFeedback(res.stateDelta);

        // Background Medium-tier automatic lossless memory compression every 5 turns
        if ((state.turnCount + 1) % 5 === 0) {
          invokeTaggedMode<{ content: MemoryBlock }>({
            config,
            state,
            settings,
            modeTag: '[TAG:MODE_COMPRESS]',
            tierOverride: 'medium',
            userAction: `请对最近 5 轮剧情摘要进行无损压缩：\n${[...state.recentSummaries.slice(-4), res.summary].join('\n')}`,
            formatGuardEnabled: true,
            onLog: pushAiLog,
          })
            .then(({ data: cmp }) => {
              const block = cmp?.content;
              if (block && block.summary) {
                setState((prev) => ({
                  ...prev,
                  memory: [...prev.memory.slice(-6), block],
                }));
              }
            })
            .catch(() => {
              // Silent non-blocking compression failure
            });
        }
      } catch (err) {
        setLastFailedAction(actionText);
        setErrorToast(err instanceof Error ? err.message : '生成剧情失败，请检查模型配置或重试');
      } finally {
        setIsGenerating(false);
      }
    },
    [config, state, settings, applyTurnResult, resolver, formatGuardEnabled, pushAiLog, showDeltaFeedback]
  );

  const handleSendSms = async (charId: string, text: string) => {
    const nowTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setState((prev) => ({
      ...prev,
      moduleData: {
        ...prev.moduleData,
        smsThreads: {
          ...prev.moduleData.smsThreads,
          [charId]: [...(prev.moduleData.smsThreads[charId] || []), { sender: 'player', text, time: nowTime }],
        },
      },
    }));

    setIsGenerating(true);
    try {
      let reply: { reply_time: string; messages: string[]; affection_delta?: number };
      if (detectRuntimeEnvironment(settings, 'small') === 'mock') {
        await new Promise((r) => setTimeout(r, 380));
        reply = runMockSmsReply(config, charId, text);
      } else {
        const { data } = await invokeTaggedMode<{
          content: { reply_time?: string; messages?: string[]; affection_delta?: number };
        }>({
          config,
          state,
          settings,
          modeTag: '[TAG:MODE_SMS]',
          tierOverride: 'small',
          activeCharIds: [charId],
          userAction: `向角色 ${charId} 发送私聊消息：${text}`,
          formatGuardEnabled,
          onLog: pushAiLog,
        });
        reply = {
          reply_time: data.content?.reply_time || nowTime,
          messages: data.content?.messages || ['……'],
          affection_delta: data.content?.affection_delta,
        };
      }

      setState((prev) => ({
        ...prev,
        affection: reply.affection_delta
          ? { ...prev.affection, [charId]: Math.min(100, (prev.affection[charId] ?? 20) + reply.affection_delta) }
          : prev.affection,
        moduleData: {
          ...prev.moduleData,
          smsThreads: {
            ...prev.moduleData.smsThreads,
            [charId]: [
              ...(prev.moduleData.smsThreads[charId] || []),
              ...reply.messages.map((msg) => ({ sender: 'char' as const, text: msg, time: reply.reply_time })),
            ],
          },
        },
      }));
    } catch (err) {
      setErrorToast(err instanceof Error ? err.message : '私聊回复失败');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveSlot = (slotId: string) => {
    const ch = config.storyArc.chapters.find((c) => c.id === state.chapterId);
    const slot: SaveSlot = {
      slotId,
      savedAt: new Date().toISOString(),
      title: state.sceneTitle,
      timeLabel: state.timeLabel,
      chapterTitle: ch?.title || state.sceneTitle,
      previewText:
        currentLine && (currentLine.kind === 'dialogue' || currentLine.kind === 'narrator' || currentLine.kind === 'npc')
          ? currentLine.text
          : state.sceneTitle,
      state,
    };
    const next = [...saves.filter((s) => s.slotId !== slotId), slot];
    setSaves(next);
    writeSaveSlots(config.slug, next);
  };

  const handleLoadSlot = (slot: SaveSlot) => {
    setState({ ...slot.state, screen: 'playing' });
    setActiveModal('none');
  };

  const handleDeleteSlot = (slotId: string) => {
    const next = saves.filter((s) => s.slotId !== slotId);
    setSaves(next);
    writeSaveSlots(config.slug, next);
  };

  const handleExportSaves = () => {
    const blob = new Blob([JSON.stringify(saves, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.slug}-saves.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSaves = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as SaveSlot[];
      if (Array.isArray(parsed)) {
        setSaves(parsed);
        writeSaveSlots(config.slug, parsed);
      }
    } catch {
      setErrorToast('存档 JSON 格式无效');
    }
  };

  // Phase 0: Compact Inline Launcher Card inside SillyTavern chat bubble
  if (!hasEntered) {
    return (
      <>
        <LauncherCard
          config={config}
          settings={settings}
          env={env}
          presetStatus={presetStatus}
          presetBusy={presetBusy}
          manifest={packManifest}
          packCached={packReady}
          manifestError={manifestError}
          formatGuardEnabled={formatGuardEnabled}
          onTogglePresetGuard={handleTogglePresetGuard}
          onOpenAiSettings={() => {
            setSettingsTab('ai');
            setActiveModal('settings');
          }}
          onEnterGame={handleEnterGame}
        />
        {activeModal === 'settings' && (
          <SettingsModal
            initialTab={settingsTab}
            settings={settings}
            themePreset={themePreset}
            cachedPack={cachedMeta}
            aiLogs={aiLogs}
            onChangeSettings={updateSettings}
            onChangeTheme={setThemePreset}
            onRedownloadPack={() => {
              setActiveModal('none');
              setPackReady(false);
              handleEnterGame();
              startRemoteDownload(packManifest, settings.customPackUrl || undefined);
            }}
            onImportLocalZip={handleImportLocalZip}
            onClearPackCache={async () => {
              await clearCachedPack(config.slug);
              setCachedMeta(null);
              setAssetUrls({});
              setPackReady(false);
            }}
            onClose={() => setActiveModal('none')}
          />
        )}
      </>
    );
  }

  // Mobile portrait orientation guard inside fullscreen mode
  const showOrientationGuard = isPortrait && !allowPortrait;
  const showMobileFsPrompt =
    !showOrientationGuard &&
    isTouchMobile() &&
    !isInBrowserFullscreen() &&
    !dismissedFsPrompt &&
    packReady;

  // Phase 1: Full-Bleed Remote Asset Pack Downloader
  if (!packReady) {
    return (
      <>
        {showOrientationGuard && (
          <OrientationBlocker
            onContinuePortrait={() => setAllowPortrait(true)}
            onExitToTavern={handleExitToTavern}
          />
        )}
        <PackDownloadOverlay
          title={config.meta.title}
          subtitle={config.meta.subtitle}
          previewBgUrl={config.previewBgUrl}
          manifest={packManifest}
          progress={downloadProgress}
          customUrl={settings.customPackUrl}
          onStartDownload={(override) => {
            if (override) updateSettings({ customPackUrl: override });
            startRemoteDownload(packManifest, override);
          }}
          onImportLocalZip={handleImportLocalZip}
          onSkipPreview={() => setPackReady(true)}
          onExitToTavern={handleExitToTavern}
        />
      </>
    );
  }

  const autoSave = saves.find((s) => s.slotId === 'autosave');
  const currentChapter = config.storyArc.chapters.find((c) => c.id === state.chapterId);
  const currentEnding = state.endingId
    ? config.storyArc.endings?.find((e) => e.id === state.endingId)
    : null;
  const activeSpeakerId = currentLine?.kind === 'dialogue' ? currentLine.charId : undefined;

  return (
    <div className="relative w-full h-full min-h-[100dvh] overflow-hidden">
      {showOrientationGuard && (
        <OrientationBlocker
          onContinuePortrait={() => setAllowPortrait(true)}
          onExitToTavern={handleExitToTavern}
        />
      )}
      {showMobileFsPrompt && (
        <FullscreenPromptModal
          onAccept={async () => {
            setDismissedFsPrompt(true);
            await requestBrowserFullscreen();
          }}
          onDismiss={() => setDismissedFsPrompt(true)}
        />
      )}
      {state.screen === 'title' ? (
        <TitleScreen
          config={config}
          resolver={resolver}
          env={env}
          hasAutoSave={Boolean(autoSave)}
          onNewGame={() => setState({ ...createInitialGameState(config), screen: 'playing' })}
          onContinue={() => autoSave && setState({ ...autoSave.state, screen: 'playing' })}
          onOpenLoad={() => setActiveModal('load')}
          onOpenSettings={() => setActiveModal('settings')}
          onToggleFullscreen={handleToggleFullscreen}
          onExitToTavern={handleExitToTavern}
        />
      ) : (
        <>
          <GalStage
            bgId={state.currentBgId}
            cgId={state.currentCgId}
            sprites={state.sprites}
            activeSpeakerId={activeSpeakerId}
            characters={config.characters}
            resolver={resolver}
            flashTick={flashTick}
            dimmed={showChoices || state.playMode === 'story'}
            onStageClick={() => {
              if (hideUi) setHideUi(false);
            }}
          />

          {/* Top-left airy Day / Chapter pill (matching ui-dialogue-ref.png) */}
          {!hideUi && (
            <div className="absolute top-3 left-3 md:top-4 md:left-6 z-35 flex items-center gap-2">
              <div
                className="px-3.5 py-1 rounded-full text-xs md:text-sm font-medium backdrop-blur-md whitespace-nowrap"
                style={{
                  fontFamily: 'var(--ctg-font-display)',
                  background: 'rgba(255, 255, 255, 0.88)',
                  border: '1.5px solid var(--ctg-border)',
                  color: 'var(--ctg-text)',
                  boxShadow: '0 4px 14px rgba(74, 114, 160, 0.10)',
                }}
              >
                {state.timeLabel}
              </div>
              {currentChapter && (
                <div
                  className="hidden lg:block px-3.5 py-1 rounded-full text-xs backdrop-blur-md whitespace-nowrap"
                  style={{
                    background: 'rgba(255, 255, 255, 0.80)',
                    border: '1px solid var(--ctg-border-soft)',
                    color: 'var(--ctg-text-muted)',
                  }}
                >
                  {currentChapter.title}
                </div>
              )}
            </div>
          )}

          {/* Top-right adaptive module bar (only mounts enabledModules!) */}
          {!hideUi && (
            <div className="absolute top-3 right-3 md:top-4 md:right-6 z-35 flex items-center gap-1.5 md:gap-2">
              {config.enabledModules.map((modId) => {
                const meta = MODULE_META[modId];
                if (!meta) return null;
                const active = activeModule === modId;
                return (
                  <button
                    key={modId}
                    type="button"
                    onClick={() => setActiveModule((prev) => (prev === modId ? null : modId))}
                    className="inline-flex items-center gap-1.5 px-2.5 md:px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md transition-all hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
                    style={{
                      background: active ? 'var(--ctg-accent)' : 'rgba(255, 255, 255, 0.88)',
                      color: active ? '#fff' : 'var(--ctg-text)',
                      border: `1.5px solid ${active ? 'var(--ctg-accent)' : 'var(--ctg-border)'}`,
                      boxShadow: '0 4px 14px rgba(74, 114, 160, 0.10)',
                    }}
                  >
                    {meta.icon}
                    <span className="hidden sm:inline">{meta.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="inline-flex items-center justify-center w-8 h-8 rounded-full backdrop-blur-md cursor-pointer"
                style={{
                  background: 'rgba(255, 255, 255, 0.88)',
                  border: '1.5px solid var(--ctg-border)',
                  color: 'var(--ctg-text-muted)',
                }}
                title="切换全屏"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, screen: 'title' }))}
                className="inline-flex items-center justify-center w-8 h-8 rounded-full backdrop-blur-md cursor-pointer"
                style={{
                  background: 'rgba(255, 255, 255, 0.88)',
                  border: '1.5px solid var(--ctg-border)',
                  color: 'var(--ctg-text-muted)',
                }}
                title="返回标题画面"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleExitToTavern}
                className="inline-flex items-center justify-center w-8 h-8 rounded-full backdrop-blur-md cursor-pointer"
                style={{
                  background: 'rgba(255, 255, 255, 0.88)',
                  border: '1.5px solid #f7b7c8',
                  color: '#c0486c',
                }}
                title="退出全屏返回酒馆"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Restore UI floating pill when UI is hidden */}
          {hideUi && (
            <button
              type="button"
              onClick={() => setHideUi(false)}
              className="absolute bottom-5 right-5 z-40 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs backdrop-blur-md cursor-pointer"
              style={{
                background: 'rgba(255,255,255,0.85)',
                border: '1px solid var(--ctg-border)',
                color: 'var(--ctg-text)',
              }}
            >
              <Eye className="w-3.5 h-3.5" />
              显示界面
            </button>
          )}

          {/* Floating Affinity / Stat / Chapter Delta Feedback */}
          {deltaToasts.length > 0 && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-45 flex flex-wrap justify-center gap-2 pointer-events-none ctg-anim-fade">
              {deltaToasts.map((t) => (
                <div
                  key={t.id}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md shadow-sm"
                  style={{
                    background:
                      t.tone === 'affection'
                        ? 'rgba(255, 241, 245, 0.94)'
                        : t.tone === 'chapter'
                          ? 'rgba(232, 243, 254, 0.96)'
                          : 'rgba(255, 255, 255, 0.94)',
                    border: `1.5px solid ${t.tone === 'affection' ? '#f4a5b8' : 'var(--ctg-border)'}`,
                    color: t.tone === 'affection' ? '#be4b6d' : 'var(--ctg-accent-text)',
                  }}
                >
                  {t.label}
                </div>
              ))}
            </div>
          )}

          {/* Actionable Error Recovery Toast */}
          {errorToast && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl text-xs bg-rose-50/95 text-rose-700 border border-rose-200 shadow-md flex items-center gap-3 backdrop-blur-md">
              <span>{errorToast}</span>
              {lastFailedAction && (
                <button
                  type="button"
                  onClick={() => handlePlayerAction(lastFailedAction)}
                  className="px-2.5 py-1 rounded-full bg-rose-500 text-white font-medium cursor-pointer whitespace-nowrap"
                >
                  重试
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSettingsTab('ai');
                  setActiveModal('settings');
                }}
                className="underline cursor-pointer whitespace-nowrap"
              >
                查看模型与日志
              </button>
            </div>
          )}

          {/* Branching Choice Overlay */}
          {!hideUi && showChoices && (
            <ChoiceOverlay
              choices={state.choices}
              isGenerating={isGenerating}
              onSelectChoice={handlePlayerAction}
            />
          )}

          {/* Ending Card */}
          {currentEnding && (
            <div className="absolute inset-0 z-45 flex items-center justify-center p-6 backdrop-blur-sm bg-white/40">
              <div
                className="max-w-md w-full rounded-3xl p-8 text-center ctg-anim-fade"
                style={{
                  background: 'var(--ctg-surface-strong)',
                  border: '1.5px solid var(--ctg-border)',
                  boxShadow: 'var(--ctg-shadow)',
                }}
              >
                <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ctg-accent-text)' }}>
                  THE END
                </div>
                <h2 className="text-2xl font-semibold mb-2" style={{ fontFamily: 'var(--ctg-font-display)' }}>
                  {currentEnding.title}
                </h2>
                {currentEnding.description && (
                  <p className="text-sm leading-relaxed mb-6" style={{ color: 'var(--ctg-text-muted)' }}>
                    {currentEnding.description}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setState({ ...createInitialGameState(config), screen: 'title' })}
                  className="px-6 py-2.5 rounded-full text-sm text-white cursor-pointer"
                  style={{ background: 'var(--ctg-accent)' }}
                >
                  返回标题画面
                </button>
              </div>
            </div>
          )}

          {/* Dialogue Box */}
          {!hideUi && (
            <DialogueBox
              line={currentLine}
              playMode={state.playMode}
              proseText={state.proseText}
              characters={config.characters}
              textSpeed={settings.textSpeed}
              autoPlay={settings.autoPlay}
              autoDelayMs={settings.autoDelayMs}
              isGenerating={isGenerating}
              hasNextLine={hasNextLine}
              onAdvance={handleAdvanceLine}
              onToggleAuto={() => updateSettings({ autoPlay: !settings.autoPlay })}
              onTogglePlayMode={() =>
                setState((prev) => ({ ...prev, playMode: prev.playMode === 'gal' ? 'story' : 'gal' }))
              }
              onToggleHideUi={() => setHideUi(true)}
              onOpenBacklog={() => setActiveModal('backlog')}
              onOpenSave={() => setActiveModal('save')}
              onOpenLoad={() => setActiveModal('load')}
              onOpenSettings={() => setActiveModal('settings')}
            />
          )}

          {/* Active Adaptive Module Panels */}
          {activeModule === 'relationship' && (
            <RelationshipPanel
              config={config}
              state={state}
              resolver={resolver}
              onClose={() => setActiveModule(null)}
            />
          )}
          {activeModule === 'phone' && (
            <PhonePanel
              config={config}
              state={state}
              resolver={resolver}
              isBusy={isGenerating}
              onSendSms={handleSendSms}
              onClose={() => setActiveModule(null)}
            />
          )}
          {activeModule === 'schedule' && (
            <SchedulePanel
              config={config}
              state={state}
              onTriggerSlot={(title, locId) => {
                setState((prev) => ({ ...prev, locationId: locId }));
                handlePlayerAction(`前往日程活动：${title}`);
              }}
              onClose={() => setActiveModule(null)}
            />
          )}
          {activeModule === 'map' && (
            <MapPanel
              config={config}
              state={state}
              resolver={resolver}
              onTravel={(locId, locName) => {
                setState((prev) => ({ ...prev, locationId: locId }));
                handlePlayerAction(`移动到地点：${locName}`);
              }}
              onClose={() => setActiveModule(null)}
            />
          )}
          {activeModule === 'inventory' && (
            <InventoryPanel
              state={state}
              resolver={resolver}
              onUseItem={(itemName) => handlePlayerAction(`出示并使用物品「${itemName}」`)}
              onClose={() => setActiveModule(null)}
            />
          )}
        </>
      )}

      {/* System Modals */}
      {activeModal === 'backlog' && (
        <BacklogModal items={state.backlog} onClose={() => setActiveModal('none')} />
      )}
      {(activeModal === 'save' || activeModal === 'load') && (
        <SaveLoadModal
          mode={activeModal}
          slots={saves}
          onSaveToSlot={handleSaveSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
          onExportSaves={handleExportSaves}
          onImportSaves={handleImportSaves}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'settings' && (
        <SettingsModal
          initialTab={settingsTab}
          settings={settings}
          themePreset={themePreset}
          cachedPack={cachedMeta}
          aiLogs={aiLogs}
          onChangeSettings={updateSettings}
          onChangeTheme={setThemePreset}
          onRedownloadPack={() => {
            setActiveModal('none');
            setPackReady(false);
            startRemoteDownload(packManifest, settings.customPackUrl || undefined);
          }}
          onImportLocalZip={handleImportLocalZip}
          onClearPackCache={async () => {
            await clearCachedPack(config.slug);
            setCachedMeta(null);
            setAssetUrls({});
            setActiveModal('none');
            setPackReady(false);
            setDownloadProgress({
              phase: 'error',
              loadedBytes: 0,
              totalBytes: packManifest?.totalBytes || 0,
              speedBps: 0,
              message: '本地资产包缓存已清空，点击下方按钮重新下载。',
            });
          }}
          onClose={() => setActiveModal('none')}
        />
      )}
    </div>
  );
};
