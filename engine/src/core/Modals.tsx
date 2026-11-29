import React, { useRef, useState } from 'react';
import {
  Cpu,
  Download,
  FolderArchive,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { THEME_PRESETS } from '../themes/presets';
import { fetchApiSourceModels } from '../bridge/tavern-bridge';
import type {
  AiRequestLog,
  ApiSource,
  BacklogItem,
  EngineSettings,
  ModelTier,
  SaveSlot,
  ThemePresetId,
} from '../types/game';
import type { CachedPackMeta } from '../assets/pack-cache';

const ModalShell: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title,
  onClose,
  children,
}) => (
  <div
    className="fixed inset-0 z-[110] flex items-center justify-center p-4 backdrop-blur-sm"
    style={{ background: 'rgba(39, 54, 73, 0.28)' }}
    onClick={onClose}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-2xl max-h-[86dvh] flex flex-col rounded-3xl overflow-hidden ctg-anim-fade"
      style={{
        background: 'var(--ctg-surface-strong)',
        border: '1.5px solid var(--ctg-border)',
        boxShadow: 'var(--ctg-shadow)',
      }}
    >
      <div
        className="flex items-center justify-between px-6 py-3.5 border-b shrink-0"
        style={{ borderColor: 'var(--ctg-border-soft)' }}
      >
        <h2
          className="text-base md:text-lg font-semibold"
          style={{ fontFamily: 'var(--ctg-font-display)', color: 'var(--ctg-text)' }}
        >
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
          style={{ color: 'var(--ctg-text-muted)' }}
          aria-label="关闭"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 md:p-6 overflow-y-auto ctg-scrollbar">{children}</div>
    </div>
  </div>
);

export const BacklogModal: React.FC<{ items: BacklogItem[]; onClose: () => void }> = ({
  items,
  onClose,
}) => (
  <ModalShell title="剧情回顾 · Backlog" onClose={onClose}>
    {items.length === 0 ? (
      <p className="text-sm text-center py-8" style={{ color: 'var(--ctg-text-muted)' }}>
        暂无历史对话记录。
      </p>
    ) : (
      <div className="flex flex-col gap-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl px-4 py-3"
            style={{
              background: 'var(--ctg-surface-soft)',
              border: '1px solid var(--ctg-border-soft)',
            }}
          >
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
                {item.speaker}
              </span>
              {item.timeLabel && <span style={{ color: 'var(--ctg-text-muted)' }}>{item.timeLabel}</span>}
            </div>
            <p className="text-sm leading-relaxed" style={{ fontFamily: 'var(--ctg-font-display)' }}>
              {item.text}
            </p>
          </div>
        ))}
      </div>
    )}
  </ModalShell>
);

export const SaveLoadModal: React.FC<{
  mode: 'save' | 'load';
  slots: SaveSlot[];
  onSaveToSlot: (slotId: string) => void;
  onLoadSlot: (slot: SaveSlot) => void;
  onDeleteSlot: (slotId: string) => void;
  onExportSaves: () => void;
  onImportSaves: (file: File) => void;
  onClose: () => void;
}> = ({
  mode,
  slots,
  onSaveToSlot,
  onLoadSlot,
  onDeleteSlot,
  onExportSaves,
  onImportSaves,
  onClose,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const slotIds = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5', 'slot-6'];

  return (
    <ModalShell title={mode === 'save' ? '保存进度 · Save' : '读取进度 · Load'} onClose={onClose}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">
        {slotIds.map((id, idx) => {
          const existing = slots.find((s) => s.slotId === id);
          return (
            <div
              key={id}
              className="rounded-2xl p-4 flex flex-col justify-between gap-2 transition-all"
              style={{
                background: 'var(--ctg-surface-soft)',
                border: '1px solid var(--ctg-border-soft)',
              }}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
                  ARCHIVE 0{idx + 1}
                </span>
                {existing && (
                  <span style={{ color: 'var(--ctg-text-muted)' }}>
                    {new Date(existing.savedAt).toLocaleString('zh-CN', { hour12: false })}
                  </span>
                )}
              </div>
              {existing ? (
                <div>
                  <div className="text-sm font-medium">{existing.chapterTitle}</div>
                  <div className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--ctg-text-muted)' }}>
                    {existing.timeLabel} · {existing.previewText}
                  </div>
                </div>
              ) : (
                <div className="text-xs py-3" style={{ color: 'var(--ctg-text-muted)' }}>
                  空存档槽位
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                {mode === 'save' ? (
                  <button
                    type="button"
                    onClick={() => onSaveToSlot(id)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-medium text-white cursor-pointer"
                    style={{ background: 'var(--ctg-accent)' }}
                  >
                    {existing ? '覆盖保存' : '保存到此槽位'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!existing}
                    onClick={() => existing && onLoadSlot(existing)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-medium text-white cursor-pointer disabled:opacity-35"
                    style={{ background: 'var(--ctg-accent)' }}
                  >
                    读取此存档
                  </button>
                )}
                {existing && (
                  <button
                    type="button"
                    onClick={() => onDeleteSlot(id)}
                    className="ml-auto p-1.5 rounded-full hover:bg-rose-50 text-rose-400 cursor-pointer"
                    title="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-3 pt-3 border-t" style={{ borderColor: 'var(--ctg-border-soft)' }}>
        <button
          type="button"
          onClick={onExportSaves}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs cursor-pointer"
          style={{ border: '1px solid var(--ctg-border)', color: 'var(--ctg-text)' }}
        >
          <Download className="w-3.5 h-3.5" />
          导出存档 JSON
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs cursor-pointer"
          style={{ border: '1px solid var(--ctg-border)', color: 'var(--ctg-text)' }}
        >
          <Upload className="w-3.5 h-3.5" />
          导入存档 JSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportSaves(f);
          }}
        />
      </div>
    </ModalShell>
  );
};

const TIER_INFO: Array<{ key: ModelTier; title: string; role: string }> = [
  { key: 'large', title: '大模型（Large）', role: '核心主线剧情演绎、Galgame 剧本、小说正文、剧情分叉与好感度决策' },
  { key: 'medium', title: '中模型（Medium）', role: '每日日程排期、晨间简报、道具/线索生成、长线剧情无损记忆压缩' },
  { key: 'small', title: '小模型（Small）', role: '手机私聊秒回、社交动态评论、残缺 JSON 自动格式修复兜底' },
];

export const SettingsModal: React.FC<{
  initialTab?: 'general' | 'ai' | 'pack';
  settings: EngineSettings;
  themePreset: ThemePresetId;
  cachedPack: CachedPackMeta | null;
  aiLogs: AiRequestLog[];
  onChangeSettings: (patch: Partial<EngineSettings>) => void;
  onChangeTheme: (preset: ThemePresetId) => void;
  onRedownloadPack: () => void;
  onImportLocalZip: (file: File) => void;
  onClearPackCache: () => void;
  onClose: () => void;
}> = ({
  initialTab = 'general',
  settings,
  themePreset,
  cachedPack,
  aiLogs,
  onChangeSettings,
  onChangeTheme,
  onRedownloadPack,
  onImportLocalZip,
  onClearPackCache,
  onClose,
}) => {
  const [tab, setTab] = useState<'general' | 'ai' | 'pack'>(initialTab);
  const zipRef = useRef<HTMLInputElement>(null);

  const updateAi = (patch: Partial<EngineSettings['ai']>) => {
    onChangeSettings({ ai: { ...settings.ai, ...patch } });
  };

  const addApiSource = () => {
    const idx = settings.ai.apiSources.length + 1;
    const next: ApiSource = {
      id: `api-source-${Date.now()}`,
      name: `API 源 ${idx}`,
      url: '',
      apiKey: '',
      models: [],
      status: 'idle',
    };
    updateAi({ apiSources: [...settings.ai.apiSources, next] });
  };

  const updateSource = (id: string, patch: Partial<ApiSource>) => {
    updateAi({
      apiSources: settings.ai.apiSources.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const removeSource = (id: string) => {
    const nextTiers = { ...settings.ai.tiers };
    for (const k of ['large', 'medium', 'small'] as ModelTier[]) {
      if (nextTiers[k].sourceId === id) nextTiers[k] = { mode: 'tavern' };
    }
    updateAi({
      apiSources: settings.ai.apiSources.filter((s) => s.id !== id),
      tiers: nextTiers,
    });
  };

  const handleFetchModels = async (src: ApiSource) => {
    updateSource(src.id, { status: 'loading', errorMessage: undefined });
    try {
      const models = await fetchApiSourceModels(src.url, src.apiKey);
      updateSource(src.id, { status: 'ready', models, errorMessage: undefined });
    } catch (err) {
      updateSource(src.id, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : '连接失败',
      });
    }
  };

  return (
    <ModalShell title="系统、AI 三级模型与资源包设置" onClose={onClose}>
      {/* Tabs */}
      <div className="flex items-center gap-2 mb-5 pb-3 border-b" style={{ borderColor: 'var(--ctg-border-soft)' }}>
        {[
          { id: 'general', label: '基础与视听' },
          { id: 'ai', label: 'AI 三级模型与日志' },
          { id: 'pack', label: '远程资源包缓存' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as 'general' | 'ai' | 'pack')}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all"
            style={{
              background: tab === item.id ? 'var(--ctg-accent)' : 'var(--ctg-surface-soft)',
              color: tab === item.id ? '#fff' : 'var(--ctg-text)',
              border: '1px solid var(--ctg-border-soft)',
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <div className="flex flex-col gap-5 text-sm">
          <div>
            <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ctg-accent-text)' }}>
              日式清快主题预设
            </div>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(THEME_PRESETS) as ThemePresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme(id)}
                  className="px-3.5 py-1.5 rounded-full text-xs cursor-pointer transition-all"
                  style={{
                    background: themePreset === id ? 'var(--ctg-accent)' : 'var(--ctg-surface-soft)',
                    color: themePreset === id ? '#fff' : 'var(--ctg-text)',
                    border: '1px solid var(--ctg-border-soft)',
                  }}
                >
                  {THEME_PRESETS[id].label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ctg-accent-text)' }}>
                BGM 音量（{Math.round(settings.bgmVolume * 100)}%）
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.bgmVolume * 100)}
                onChange={(e) => onChangeSettings({ bgmVolume: Number(e.target.value) / 100 })}
                className="w-full"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
                  UI / 音效音量（{Math.round(settings.sfxVolume * 100)}%）
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.muted}
                    onChange={(e) => onChangeSettings({ muted: e.target.checked })}
                  />
                  静音
                </label>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.sfxVolume * 100)}
                onChange={(e) => onChangeSettings({ sfxVolume: Number(e.target.value) / 100 })}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ctg-accent-text)' }}>
                打字机速度（{settings.textSpeed} 字/秒）
              </label>
              <input
                type="range"
                min={15}
                max={100}
                value={settings.textSpeed}
                onChange={(e) => onChangeSettings({ textSpeed: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ctg-accent-text)' }}>
                自动播放停顿（{(settings.autoDelayMs / 1000).toFixed(1)} 秒）
              </label>
              <input
                type="range"
                min={1000}
                max={6000}
                step={200}
                value={settings.autoDelayMs}
                onChange={(e) => onChangeSettings({ autoDelayMs: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'ai' && (
        <div className="flex flex-col gap-5 text-sm">
          {/* 1. 3-Tier Model Assignment */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--ctg-accent-text)' }}>
                <Cpu className="w-4 h-4" />
                三级模型分层分配（大 / 中 / 小独立配置）
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.ai.responseFixerEnabled}
                  onChange={(e) => updateAi({ responseFixerEnabled: e.target.checked })}
                />
                启用小模型 JSON 自动修复
              </label>
            </div>

            {TIER_INFO.map(({ key, title, role }) => {
              const binding = settings.ai.tiers[key];
              const selectedSource = settings.ai.apiSources.find((s) => s.id === binding.sourceId);
              return (
                <div
                  key={key}
                  className="rounded-2xl p-3.5"
                  style={{
                    background: 'var(--ctg-surface-soft)',
                    border: '1px solid var(--ctg-border-soft)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold">{title}</span>
                    <select
                      value={binding.mode}
                      onChange={(e) => {
                        const mode = e.target.value as 'tavern' | 'custom';
                        const firstSrc = settings.ai.apiSources[0];
                        updateAi({
                          tiers: {
                            ...settings.ai.tiers,
                            [key]:
                              mode === 'custom'
                                ? { mode: 'custom', sourceId: binding.sourceId || firstSrc?.id, model: binding.model || firstSrc?.models[0] || '' }
                                : { mode: 'tavern' },
                          },
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs outline-none"
                      style={{ background: 'var(--ctg-surface-strong)', border: '1px solid var(--ctg-border)' }}
                    >
                      <option value="tavern">跟随酒馆当前默认 API</option>
                      <option value="custom">指定独立自定义模型</option>
                    </select>
                  </div>
                  <p className="text-[11px] mb-2" style={{ color: 'var(--ctg-text-muted)' }}>
                    职责：{role}
                  </p>

                  {binding.mode === 'custom' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={binding.sourceId || ''}
                        onChange={(e) => {
                          const src = settings.ai.apiSources.find((s) => s.id === e.target.value);
                          updateAi({
                            tiers: {
                              ...settings.ai.tiers,
                              [key]: { mode: 'custom', sourceId: e.target.value, model: src?.models[0] || '' },
                            },
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-xs outline-none"
                        style={{ background: 'var(--ctg-surface-strong)', border: '1px solid var(--ctg-border)' }}
                      >
                        <option value="">请选择下方已添加的 API 源</option>
                        {settings.ai.apiSources.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.url || '未填URL'})
                          </option>
                        ))}
                      </select>

                      {selectedSource && selectedSource.models.length > 0 ? (
                        <select
                          value={binding.model || ''}
                          onChange={(e) =>
                            updateAi({
                              tiers: {
                                ...settings.ai.tiers,
                                [key]: { ...binding, model: e.target.value },
                              },
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl text-xs outline-none"
                          style={{ background: 'var(--ctg-surface-strong)', border: '1px solid var(--ctg-border)' }}
                        >
                          {selectedSource.models.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={binding.model || ''}
                          onChange={(e) =>
                            updateAi({
                              tiers: {
                                ...settings.ai.tiers,
                                [key]: { ...binding, model: e.target.value },
                              },
                            })
                          }
                          placeholder="输入模型名（或点击下方拉取列表）"
                          className="px-2.5 py-1.5 rounded-xl text-xs outline-none"
                          style={{ background: 'var(--ctg-surface-strong)', border: '1px solid var(--ctg-border)' }}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 2. API Source Pool */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
                自定义 API 源池（支持酒馆内 custom_api 分流 & 无酒馆直连）
              </span>
              <button
                type="button"
                onClick={addApiSource}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs text-white cursor-pointer"
                style={{ background: 'var(--ctg-accent)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                新增 API 源
              </button>
            </div>

            {settings.ai.apiSources.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--ctg-text-muted)' }}>
                暂未添加独立 API 源（在酒馆内默认直接复用酒馆当前主模型；如需大/中/小分别走不同模型，点右上角「新增 API 源」）。
              </p>
            ) : (
              settings.ai.apiSources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-2xl p-3.5 flex flex-col gap-2"
                  style={{
                    background: 'var(--ctg-surface-soft)',
                    border: '1px solid var(--ctg-border-soft)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={src.name}
                      onChange={(e) => updateSource(src.id, { name: e.target.value })}
                      className="flex-1 px-2.5 py-1.5 rounded-xl text-xs font-medium outline-none"
                      style={{ background: 'var(--ctg-surface-strong)', border: '1px solid var(--ctg-border)' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleFetchModels(src)}
                      className="px-3 py-1.5 rounded-xl text-xs text-white cursor-pointer"
                      style={{ background: 'var(--ctg-accent)' }}
                    >
                      {src.status === 'loading' ? '拉取中…' : '拉取模型列表'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSource(src.id)}
                      className="p-1.5 rounded-xl text-rose-400 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={src.url}
                      onChange={(e) => updateSource(src.id, { url: e.target.value })}
                      placeholder="Base URL，如 https://api.openai.com/v1"
                      className="px-2.5 py-1.5 rounded-xl text-xs outline-none"
                      style={{ background: 'var(--ctg-surface-strong)', border: '1px solid var(--ctg-border)' }}
                    />
                    <input
                      type="password"
                      value={src.apiKey}
                      onChange={(e) => updateSource(src.id, { apiKey: e.target.value })}
                      placeholder="API Key（仅存本机 localStorage）"
                      className="px-2.5 py-1.5 rounded-xl text-xs outline-none"
                      style={{ background: 'var(--ctg-surface-strong)', border: '1px solid var(--ctg-border)' }}
                    />
                  </div>
                  {src.status === 'ready' && (
                    <div className="text-[11px] text-emerald-600">已拉取 {src.models.length} 个可用模型</div>
                  )}
                  {src.errorMessage && (
                    <div className="text-[11px] text-rose-500">{src.errorMessage}</div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* 3. Recent AI Request Logs */}
          <div>
            <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ctg-accent-text)' }}>
              最近 AI 调度日志（排查掉格式/模型层级）
            </div>
            {aiLogs.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--ctg-text-muted)' }}>
                暂无真实大模型请求记录。
              </p>
            ) : (
              <div className="flex flex-col gap-2 max-h-44 overflow-y-auto ctg-scrollbar">
                {aiLogs.map((lg) => (
                  <div
                    key={lg.id}
                    className="rounded-xl p-2.5 text-[11px]"
                    style={{
                      background: lg.status === 'error' ? '#fff5f7' : 'var(--ctg-surface-soft)',
                      border: `1px solid ${lg.status === 'error' ? '#fecdd3' : 'var(--ctg-border-soft)'}`,
                    }}
                  >
                    <div className="flex items-center justify-between font-medium mb-0.5">
                      <span>
                        [{lg.tier.toUpperCase()}] {lg.modeTag} · {lg.modelLabel}
                      </span>
                      <span>
                        {lg.durationMs}ms · {lg.status}
                      </span>
                    </div>
                    {lg.error && <div className="text-rose-600">{lg.error}</div>}
                    {lg.rawPreview && (
                      <div className="truncate opacity-70">{lg.rawPreview}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'pack' && (
        <div
          className="rounded-2xl p-4 text-sm"
          style={{
            background: 'var(--ctg-surface-soft)',
            border: '1px solid var(--ctg-border-soft)',
          }}
        >
          <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--ctg-accent-text)' }}>
            远程大型美术资产包缓存（IndexedDB）
          </div>
          <p className="text-xs mb-3" style={{ color: 'var(--ctg-text-muted)' }}>
            {cachedPack
              ? `当前已缓存版本 v${cachedPack.version} · ${cachedPack.fileCount} 个文件（${(cachedPack.totalBytes / 1024 / 1024).toFixed(2)} MB）`
              : '尚未检测到本地资产包缓存'}
          </p>
          <div className="mb-3">
            <label className="block text-xs mb-1" style={{ color: 'var(--ctg-text-muted)' }}>
              自定义远程资源包地址（留空使用卡片默认远程源）
            </label>
            <input
              type="text"
              value={settings.customPackUrl}
              onChange={(e) => onChangeSettings({ customPackUrl: e.target.value })}
              placeholder="https://your-cdn.example.com/slug-assets.zip"
              className="w-full px-3 py-2 rounded-xl text-xs outline-none"
              style={{
                background: 'var(--ctg-surface-strong)',
                border: '1px solid var(--ctg-border)',
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRedownloadPack}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs text-white cursor-pointer"
              style={{ background: 'var(--ctg-accent)' }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重新从远程下载
            </button>
            <button
              type="button"
              onClick={() => zipRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs cursor-pointer"
              style={{ border: '1px solid var(--ctg-border)' }}
            >
              <FolderArchive className="w-3.5 h-3.5" />
              导入本地 .zip
            </button>
            <button
              type="button"
              onClick={onClearPackCache}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs text-rose-500 cursor-pointer"
              style={{ border: '1px solid #fecdd3' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              清除缓存
            </button>
            <input
              ref={zipRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportLocalZip(f);
              }}
            />
          </div>
        </div>
      )}
    </ModalShell>
  );
};
