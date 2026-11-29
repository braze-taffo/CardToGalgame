import React from 'react';
import { BookOpen, FolderOpen, LogOut, Maximize2, Play, Settings } from 'lucide-react';
import type { AssetResolver } from '../assets/asset-resolver';
import type { RuntimeEnvironment } from '../bridge/tavern-bridge';
import type { GameConfig } from '../types/game';

interface Props {
  config: GameConfig;
  resolver: AssetResolver;
  env: RuntimeEnvironment;
  hasAutoSave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenLoad: () => void;
  onOpenSettings: () => void;
  onToggleFullscreen: () => void;
  onExitToTavern: () => void;
}

export const TitleScreen: React.FC<Props> = ({
  config,
  resolver,
  env,
  hasAutoSave,
  onNewGame,
  onContinue,
  onOpenLoad,
  onOpenSettings,
  onToggleFullscreen,
  onExitToTavern,
}) => {
  const titleBg = resolver.getTitleBg();
  const leadChar = config.characters[0];
  const leadSprite = leadChar ? resolver.getSprite(leadChar.id, leadChar.expressions[0]?.id) : null;

  const envLabel =
    env === 'sillytavern'
      ? 'SillyTavern 已连接'
      : env === 'standalone-api'
        ? '独立 API 直连'
        : '本地预览 Mock 模式';

  return (
    <div
      className="relative w-full h-full min-h-[100dvh] overflow-hidden select-none"
      style={{
        background:
          'linear-gradient(135deg, var(--ctg-bg-base) 0%, var(--ctg-bg-accent) 60%, #f3fbf7 100%)',
      }}
    >
      {/* Fullscreen sunlit background */}
      {titleBg && (
        <img
          src={titleBg}
          alt="Title Background"
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Soft airy pastel veil from left side so typography is crystal clear */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.68) 46%, rgba(255,255,255,0.08) 100%)',
        }}
      />

      {/* Featured transparent character sprite on the right */}
      {leadSprite && (
        <img
          src={leadSprite}
          alt={leadChar.name}
          className="hidden sm:block absolute right-[4%] bottom-0 h-[92%] max-h-[820px] w-auto object-contain pointer-events-none drop-shadow-[0_10px_28px_rgba(68,102,146,0.16)]"
        />
      )}

      {/* Top-right fullscreen + EXIT quick actions */}
      <div className="absolute top-3 right-3 md:top-5 md:right-6 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs backdrop-blur-md cursor-pointer whitespace-nowrap"
          style={{
            background: 'rgba(255,255,255,0.88)',
            border: '1px solid var(--ctg-border)',
            color: 'var(--ctg-text)',
          }}
          title="切换全屏"
        >
          <Maximize2 className="w-3.5 h-3.5" style={{ color: 'var(--ctg-accent)' }} />
          全屏
        </button>
        <button
          type="button"
          onClick={onExitToTavern}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md cursor-pointer whitespace-nowrap"
          style={{
            background: 'rgba(255,255,255,0.88)',
            border: '1px solid #f7b7c8',
            color: '#c0486c',
          }}
        >
          <LogOut className="w-3.5 h-3.5" />
          EXIT
        </button>
      </div>

      {/* Left title + vertical Japanese Galgame menu */}
      <div className="ctg-title-col relative z-10 h-full flex flex-col justify-between p-5 md:p-12 max-w-xl overflow-y-auto ctg-scrollbar">
        <div className="flex flex-wrap items-center gap-2 pr-28">
          <span
            className="px-3 py-1 rounded-full text-xs font-medium backdrop-blur-md whitespace-nowrap"
            style={{
              background: 'var(--ctg-surface)',
              border: '1px solid var(--ctg-border)',
              color: 'var(--ctg-accent-text)',
            }}
          >
            {config.meta.genre}
          </span>
          <span
            className="px-3 py-1 rounded-full text-xs backdrop-blur-md whitespace-nowrap"
            style={{
              background: 'var(--ctg-surface)',
              border: '1px solid var(--ctg-border-soft)',
              color: 'var(--ctg-text-muted)',
            }}
          >
            {envLabel} · {resolver.getLoadedCount()} 项资源
          </span>
        </div>

        <div className="ctg-title-hero my-auto py-3 md:py-6 ctg-anim-fade">
          <p
            className="text-[11px] tracking-[0.22em] uppercase mb-1.5 font-medium"
            style={{ color: 'var(--ctg-accent-text)' }}
          >
            Visual Novel · {config.storyArc.chapters.length} Chapters
          </p>
          <h1
            className="ctg-title-heading text-2xl sm:text-3xl md:text-5xl font-semibold leading-tight tracking-tight mb-2"
            style={{
              fontFamily: 'var(--ctg-font-display)',
              color: 'var(--ctg-text)',
              textShadow: '0 2px 14px rgba(255,255,255,0.9)',
            }}
          >
            {config.meta.title}
          </h1>
          {config.meta.subtitle && (
            <p className="ctg-title-sub text-sm md:text-base mb-3" style={{ color: 'var(--ctg-text-muted)' }}>
              {config.meta.subtitle}
            </p>
          )}
          {config.storyArc.premise && (
            <p
              className="hidden md:block text-sm leading-relaxed mb-6 max-w-lg rounded-2xl px-4 py-3 backdrop-blur-md"
              style={{
                background: 'rgba(255,255,255,0.72)',
                border: '1px solid var(--ctg-border-soft)',
                color: 'var(--ctg-text)',
              }}
            >
              {config.storyArc.premise}
            </p>
          )}

          {/* Classic clean pastel Galgame buttons */}
          <div className="ctg-title-menu flex flex-col gap-2.5 max-w-xs">
            <button
              type="button"
              onClick={onNewGame}
              className="ctg-title-btn group flex items-center justify-between px-5 py-3 rounded-2xl text-sm md:text-base font-medium transition-all hover:-translate-y-0.5 cursor-pointer backdrop-blur-md"
              style={{
                background: 'var(--ctg-surface-strong)',
                border: '1.5px solid var(--ctg-border)',
                color: 'var(--ctg-text)',
                boxShadow: 'var(--ctg-shadow)',
              }}
            >
              <span className="flex items-center gap-2.5" style={{ fontFamily: 'var(--ctg-font-display)' }}>
                <Play className="w-4 h-4" style={{ color: 'var(--ctg-accent)' }} />
                开始新的物语
              </span>
              <span className="text-xs tracking-widest opacity-60 group-hover:opacity-100">START</span>
            </button>

            {hasAutoSave && (
              <button
                type="button"
                onClick={onContinue}
                className="ctg-title-btn group flex items-center justify-between px-5 py-2.5 rounded-2xl text-sm font-medium transition-all hover:-translate-y-0.5 cursor-pointer backdrop-blur-md"
                style={{
                  background: 'var(--ctg-surface)',
                  border: '1.5px solid var(--ctg-border-soft)',
                  color: 'var(--ctg-text)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4" style={{ color: 'var(--ctg-secondary)' }} />
                  继续上次进度
                </span>
                <span className="text-xs tracking-widest opacity-55">CONTINUE</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenLoad}
                className="ctg-title-btn flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs md:text-sm transition-all hover:-translate-y-0.5 cursor-pointer backdrop-blur-md whitespace-nowrap"
                style={{
                  background: 'var(--ctg-surface)',
                  border: '1px solid var(--ctg-border-soft)',
                  color: 'var(--ctg-text)',
                }}
              >
                <FolderOpen className="w-4 h-4" style={{ color: 'var(--ctg-accent)' }} />
                读取存档
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="ctg-title-btn flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs md:text-sm transition-all hover:-translate-y-0.5 cursor-pointer backdrop-blur-md whitespace-nowrap"
                style={{
                  background: 'var(--ctg-surface)',
                  border: '1px solid var(--ctg-border-soft)',
                  color: 'var(--ctg-text)',
                }}
              >
                <Settings className="w-4 h-4" style={{ color: 'var(--ctg-accent)' }} />
                系统设置
              </button>
            </div>
          </div>
        </div>

        <div className="text-[11px]" style={{ color: 'var(--ctg-text-muted)' }}>
          {config.meta.creator ? `Original / Adapted by ${config.meta.creator}` : 'Powered by card-to-galgame'}
        </div>
      </div>
    </div>
  );
};
