import React from 'react';
import { X } from 'lucide-react';
import type { AssetResolver } from '../assets/asset-resolver';
import type { GameConfig, GameState } from '../types/game';

interface Props {
  config: GameConfig;
  state: GameState;
  resolver: AssetResolver;
  onClose: () => void;
}

/**
 * Modeled directly after ui-choice-menu-ref.png:
 * Airy milky-white frosted right drawer with real character portrait art
 * and soft sakura-pink / sky-blue pastel progress bars.
 */
export const RelationshipPanel: React.FC<Props> = ({ config, state, resolver, onClose }) => {
  const currentChapterIdx = Math.max(
    0,
    config.storyArc.chapters.findIndex((c) => c.id === state.chapterId)
  );
  const currentChapter = config.storyArc.chapters[currentChapterIdx];

  return (
    <div
      className="fixed top-4 right-4 bottom-4 w-[330px] max-w-[90vw] z-45 rounded-3xl flex flex-col overflow-hidden backdrop-blur-md ctg-anim-fade"
      style={{
        background: 'rgba(255, 255, 255, 0.92)',
        border: '1.5px solid var(--ctg-border)',
        boxShadow: 'var(--ctg-shadow)',
      }}
    >
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--ctg-border-soft)' }}
      >
        <span className="text-sm font-semibold" style={{ fontFamily: 'var(--ctg-font-display)' }}>
          人物羁绊与章节进度
        </span>
        <button type="button" onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 cursor-pointer">
          <X className="w-4 h-4" style={{ color: 'var(--ctg-text-muted)' }} />
        </button>
      </div>

      <div className="p-4 overflow-y-auto ctg-scrollbar flex flex-col gap-4">
        {/* Linear Chapter Progress */}
        {currentChapter && (
          <div
            className="rounded-2xl p-3.5"
            style={{
              background: 'var(--ctg-surface-soft)',
              border: '1px solid var(--ctg-border-soft)',
            }}
          >
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
                CHAPTER 0{currentChapterIdx + 1} / 0{config.storyArc.chapters.length}
              </span>
              <span style={{ color: 'var(--ctg-text-muted)' }}>{state.timeLabel}</span>
            </div>
            <div className="text-sm font-semibold mb-1" style={{ fontFamily: 'var(--ctg-font-display)' }}>
              {currentChapter.title}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ctg-text-muted)' }}>
              目标：{currentChapter.objective}
            </p>
          </div>
        )}

        {/* Custom global stats */}
        {config.stats.length > 0 && (
          <div
            className="rounded-2xl p-3.5 flex flex-col gap-2.5"
            style={{
              background: 'var(--ctg-surface-soft)',
              border: '1px solid var(--ctg-border-soft)',
            }}
          >
            <div className="text-[11px] font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
              核心状态指标
            </div>
            {config.stats.map((s) => {
              const val = state.stats[s.id] ?? s.initial ?? 0;
              const min = s.min ?? 0;
              const max = s.max ?? 100;
              const pct = Math.max(0, Math.min(100, Math.round(((val - min) / Math.max(1, max - min)) * 100)));
              return (
                <div key={s.id}>
                  <div className="flex justify-between text-xs mb-1">
                    <span>{s.label}</span>
                    <span className="tabular-nums font-medium">
                      {val}
                      {s.unit || ''}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'rgba(148,163,184,0.18)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, background: '#9bd3f8' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Character Cards with real portrait artwork */}
        {config.characters.map((ch) => {
          const avatarUrl = resolver.getAvatar(ch.id);
          const aff = state.affection[ch.id] ?? ch.initialAffection ?? 20;
          return (
            <div
              key={ch.id}
              className="rounded-2xl p-4 flex flex-col items-center text-center"
              style={{
                background: 'rgba(255,255,255,0.92)',
                border: '1px solid var(--ctg-border-soft)',
              }}
            >
              {avatarUrl && (
                <div
                  className="w-36 h-40 rounded-2xl overflow-hidden mb-3 flex items-end justify-center"
                  style={{
                    background: 'linear-gradient(180deg, #f0f7ff 0%, #fff6f8 100%)',
                    border: '1px solid var(--ctg-border-soft)',
                  }}
                >
                  <img
                    src={avatarUrl}
                    alt={ch.name}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              )}
              <div
                className="text-lg font-semibold"
                style={{ fontFamily: 'var(--ctg-font-display)', color: 'var(--ctg-text)' }}
              >
                {ch.name}
              </div>
              {ch.title && (
                <div className="text-xs mb-3" style={{ color: 'var(--ctg-text-muted)' }}>
                  {ch.title}
                </div>
              )}

              <div className="w-full text-left mb-2">
                <div className="flex justify-between text-xs mb-1">
                  <span style={{ fontFamily: 'var(--ctg-font-display)' }}>好感度 · Affection</span>
                  <span className="tabular-nums">{aff} / 100</span>
                </div>
                <div className="h-3 rounded-full overflow-hidden" style={{ background: 'rgba(148,163,184,0.16)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${aff}%`, background: '#f7a8be' }}
                  />
                </div>
              </div>

              {ch.personality && (
                <p className="w-full text-left text-xs leading-relaxed mt-1" style={{ color: 'var(--ctg-text-muted)' }}>
                  {ch.personality}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
