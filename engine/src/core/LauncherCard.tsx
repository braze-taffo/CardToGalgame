import React from 'react';
import {
  CheckCircle2,
  Cpu,
  Loader2,
  Maximize2,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { PreflightPresetStatus } from '../bridge/preset-guard';
import { resolveTierEndpoint, type RuntimeEnvironment } from '../bridge/tavern-bridge';
import type { EngineSettings, GameConfig, PackManifest } from '../types/game';

interface Props {
  config: GameConfig;
  settings: EngineSettings;
  env: RuntimeEnvironment;
  presetStatus: PreflightPresetStatus;
  presetBusy: boolean;
  manifest: PackManifest | null;
  packCached: boolean;
  manifestError: string | null;
  formatGuardEnabled: boolean;
  onTogglePresetGuard: () => void;
  onOpenAiSettings: () => void;
  onEnterGame: () => void;
}

function formatSize(bytes?: number): string {
  if (!bytes) return '检测中…';
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/**
 * Compact vertical Launcher Card designed to sit neatly inside a narrow
 * SillyTavern chat message bubble before expanding to fullscreen on "进入全屏游戏".
 */
export const LauncherCard: React.FC<Props> = ({
  config,
  settings,
  env,
  presetStatus,
  presetBusy,
  manifest,
  packCached,
  manifestError,
  formatGuardEnabled,
  onTogglePresetGuard,
  onOpenAiSettings,
  onEnterGame,
}) => {
  const isGuardActive = presetStatus.presetReadable ? presetStatus.guardInjected : formatGuardEnabled;
  const largeLabel = resolveTierEndpoint(settings, 'large').label;
  const medLabel = resolveTierEndpoint(settings, 'medium').label;
  const smallLabel = resolveTierEndpoint(settings, 'small').label;
  const hasCustomTiers =
    settings.ai.tiers.large.mode === 'custom' ||
    settings.ai.tiers.medium.mode === 'custom' ||
    settings.ai.tiers.small.mode === 'custom';

  return (
    <div
      className="w-full min-h-[520px] flex items-center justify-center p-3 select-none"
      style={{
        background:
          'linear-gradient(155deg, #eef6ff 0%, #fff7fb 55%, #f3fbf7 100%)',
      }}
    >
      <div
        className="w-full max-w-[390px] rounded-[24px] p-4 ctg-anim-fade"
        style={{
          background: 'rgba(255, 255, 255, 0.96)',
          border: '1.5px solid var(--ctg-border)',
          boxShadow: '0 12px 30px rgba(72, 108, 152, 0.14), 0 5px 0 var(--ctg-secondary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center gap-3 pb-3.5 mb-3.5 border-b border-dashed"
          style={{ borderColor: 'var(--ctg-border-soft)' }}
        >
          <div
            className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center text-white shadow-sm"
            style={{
              background: 'linear-gradient(135deg, var(--ctg-accent) 0%, var(--ctg-secondary) 100%)',
            }}
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold truncate" style={{ color: 'var(--ctg-text)' }}>
              欢迎进入游戏
            </div>
            <div className="text-xs truncate" style={{ color: 'var(--ctg-text-muted)' }}>
              {config.meta.title} · {config.meta.genre}
            </div>
          </div>
        </div>

        {/* Preflight Checklist */}
        <div className="flex flex-col gap-2.5 mb-4">
          {/* 1. Built-in Preset Check & Real Format Guard Injection */}
          <div
            className="rounded-2xl p-3"
            style={{
              background: isGuardActive ? '#f2fbf7' : '#fff8f2',
              border: `1px solid ${isGuardActive ? '#ccefe0' : '#fde2c4'}`,
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>使用预设检测</span>
              </div>
              <span className="text-[10px] text-emerald-700">
                {presetStatus.presetReadable ? '酒馆预设已联动' : '内置护航模式'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pl-6">
              <span className="text-[11px] text-emerald-700">
                {isGuardActive ? '已注入防掉格式提示' : '未注入防掉格式提示'}
              </span>
              <button
                type="button"
                disabled={presetBusy}
                onClick={onTogglePresetGuard}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium text-white shrink-0 cursor-pointer disabled:opacity-50"
                style={{
                  background: isGuardActive ? '#f27c93' : '#5ba4e6',
                }}
              >
                {presetBusy ? '处理中…' : isGuardActive ? '取消注入' : '一键注入'}
              </button>
            </div>
          </div>

          {/* 2. Tavern Helper Version Check */}
          <div
            className="rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2"
            style={{
              background: '#f4f9ff',
              border: '1px solid var(--ctg-border-soft)',
            }}
          >
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--ctg-text)' }}>
              <CheckCircle2
                className="w-4 h-4 shrink-0"
                style={{ color: presetStatus.helperAvailable ? '#34d399' : '#60a5fa' }}
              />
              <span>酒馆助手版本检测</span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--ctg-text-muted)' }}>
              {presetStatus.helperAvailable
                ? presetStatus.helperVersion
                  ? `v${presetStatus.helperVersion} 已就绪`
                  : '已连接'
                : env === 'standalone-api'
                  ? '独立 API 直连'
                  : '本地预览 Mock'}
            </span>
          </div>

          {/* 3. Remote Asset Pack Check */}
          <div
            className="rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2"
            style={{
              background: manifestError ? '#fff5f7' : '#f4f9ff',
              border: `1px solid ${manifestError ? '#fecdd3' : 'var(--ctg-border-soft)'}`,
            }}
          >
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--ctg-text)' }}>
              {manifestError ? (
                <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />
              ) : manifest ? (
                <Wifi className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
              )}
              <span>远程美术资源包</span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--ctg-text-muted)' }}>
              {packCached
                ? `已缓存 v${manifest?.version || '1.0'}`
                : manifest
                  ? `v${manifest.version} · ${formatSize(manifest.totalBytes)}`
                  : manifestError
                    ? '离线 / 待手动导包'
                    : '检测中…'}
            </span>
          </div>

          {/* 4. 3-Tier AI Model Routing Preview */}
          <div
            className="rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2"
            style={{
              background: '#f8f6ff',
              border: '1px solid #e4dcfb',
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--ctg-text)' }}>
                <Cpu className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>三级模型分层路由</span>
              </div>
              <div className="text-[10px] pl-6 truncate mt-0.5" style={{ color: 'var(--ctg-text-muted)' }}>
                {hasCustomTiers
                  ? `大:${largeLabel} · 中:${medLabel} · 小:${smallLabel}`
                  : '大/中/小均跟随酒馆默认（可分别配置）'}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAiSettings}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 cursor-pointer"
              style={{
                background: 'rgba(255,255,255,0.9)',
                border: '1px solid #c7d2fe',
                color: '#4f46e5',
              }}
            >
              配置模型
            </button>
          </div>
        </div>

        {/* Fullscreen Enter Button */}
        <button
          type="button"
          onClick={onEnterGame}
          className="w-full py-3.5 rounded-full text-base font-bold text-white flex items-center justify-center gap-2 transition-transform active:scale-[0.98] hover:brightness-105 cursor-pointer"
          style={{
            background: 'linear-gradient(90deg, var(--ctg-accent) 0%, var(--ctg-secondary) 100%)',
            boxShadow: '0 8px 20px rgba(91, 164, 230, 0.30)',
          }}
        >
          <Maximize2 className="w-4 h-4" />
          进入全屏游戏
        </button>

        <p className="text-[11px] text-center mt-2.5" style={{ color: 'var(--ctg-text-muted)' }}>
          进入后将自动展开至全屏，可在游戏内随时点击「EXIT」返回酒馆。
        </p>
      </div>
    </div>
  );
};
