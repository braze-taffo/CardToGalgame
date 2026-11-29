import React, { useEffect, useState } from 'react';
import type { CharacterDef, ParsedScriptLine } from '../types/game';

interface Props {
  line?: ParsedScriptLine;
  playMode: 'gal' | 'story';
  proseText: string;
  characters: CharacterDef[];
  textSpeed: number;
  autoPlay: boolean;
  autoDelayMs: number;
  isGenerating: boolean;
  hasNextLine: boolean;
  onAdvance: () => void;
  onToggleAuto: () => void;
  onTogglePlayMode: () => void;
  onToggleHideUi: () => void;
  onOpenBacklog: () => void;
  onOpenSave: () => void;
  onOpenLoad: () => void;
  onOpenSettings: () => void;
}

export const DialogueBox: React.FC<Props> = ({
  line,
  playMode,
  proseText,
  characters,
  textSpeed,
  autoPlay,
  autoDelayMs,
  isGenerating,
  hasNextLine,
  onAdvance,
  onToggleAuto,
  onTogglePlayMode,
  onToggleHideUi,
  onOpenBacklog,
  onOpenSave,
  onOpenLoad,
  onOpenSettings,
}) => {
  const fullText =
    playMode === 'story'
      ? proseText
      : line && (line.kind === 'dialogue' || line.kind === 'npc' || line.kind === 'narrator')
        ? line.text
        : '';

  const [shownLen, setShownLen] = useState(0);

  useEffect(() => {
    if (playMode === 'story') {
      setShownLen(fullText.length);
      return;
    }
    setShownLen(0);
    if (!fullText) return;
    const stepMs = Math.max(12, Math.round(1000 / Math.max(10, textSpeed)));
    const timer = window.setInterval(() => {
      setShownLen((prev) => {
        if (prev >= fullText.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [fullText, textSpeed, playMode]);

  const isTyping = playMode === 'gal' && shownLen < fullText.length;

  // Auto-play timer when line finishes typing
  useEffect(() => {
    if (!autoPlay || playMode !== 'gal' || isTyping || isGenerating || !hasNextLine) return;
    const t = window.setTimeout(() => onAdvance(), autoDelayMs);
    return () => window.clearTimeout(t);
  }, [autoPlay, playMode, isTyping, isGenerating, hasNextLine, autoDelayMs, onAdvance]);

  const handleBoxClick = () => {
    if (isGenerating) return;
    if (isTyping) {
      setShownLen(fullText.length);
    } else if (hasNextLine) {
      onAdvance();
    }
  };

  let speakerName = '';
  let speakerColor: string | undefined;
  if (playMode === 'gal' && line) {
    if (line.kind === 'dialogue') {
      const ch = characters.find((c) => c.id === line.charId);
      speakerName = ch?.name || line.charId;
      speakerColor = ch?.themeColor;
    } else if (line.kind === 'npc') {
      speakerName = line.displayName;
    }
  }

  // Novel / Prose Mode (clean airy reading sheet)
  if (playMode === 'story') {
    return (
      <div className="absolute inset-x-4 md:inset-x-16 top-16 bottom-6 z-30 flex flex-col">
        <div
          className="flex-1 overflow-y-auto ctg-scrollbar rounded-3xl p-6 md:p-9 backdrop-blur-md"
          style={{
            background: 'rgba(255, 255, 255, 0.90)',
            border: '1.5px solid var(--ctg-border)',
            boxShadow: 'var(--ctg-shadow)',
          }}
        >
          <div
            className="text-base md:text-lg leading-loose whitespace-pre-wrap"
            style={{ fontFamily: 'var(--ctg-font-display)', color: 'var(--ctg-text)' }}
          >
            {isGenerating ? '正在续写下一段物语……' : proseText || '（本幕暂无轻小说正文，可切回演出模式阅读。）'}
          </div>
          <div
            className="mt-6 pt-4 border-t flex items-center justify-end gap-5 text-xs"
            style={{ borderColor: 'var(--ctg-border-soft)', color: 'var(--ctg-text-muted)' }}
          >
            <button type="button" onClick={onOpenBacklog} className="hover:opacity-100 opacity-75 cursor-pointer">回顾</button>
            <button type="button" onClick={onTogglePlayMode} className="hover:opacity-100 opacity-75 cursor-pointer">切换演出模式</button>
            <button type="button" onClick={onOpenSave} className="hover:opacity-100 opacity-75 cursor-pointer">存档</button>
            <button type="button" onClick={onOpenLoad} className="hover:opacity-100 opacity-75 cursor-pointer">读档</button>
            <button type="button" onClick={onOpenSettings} className="hover:opacity-100 opacity-75 cursor-pointer">设置</button>
          </div>
        </div>
      </div>
    );
  }

  // Classic Japanese bright pastel Galgame dialogue box (matching ui-dialogue-ref.png)
  return (
    <div className="absolute inset-x-3 md:inset-x-8 bottom-3 md:bottom-5 z-30 pointer-events-auto">
      <div className="relative max-w-5xl mx-auto">
        {/* Floating soft rounded pastel speaker nameplate straddling top-left border */}
        {speakerName && (
          <div
            className="inline-flex items-center px-6 py-1.5 rounded-full text-sm md:text-base font-medium tracking-wide absolute -top-5 left-5 z-10 backdrop-blur-md"
            style={{
              fontFamily: 'var(--ctg-font-display)',
              background: speakerColor ? `${speakerColor}26` : 'var(--ctg-accent-soft)',
              backgroundColor: 'rgba(229, 242, 255, 0.94)',
              border: '1.5px solid var(--ctg-border)',
              color: 'var(--ctg-text)',
              boxShadow: '0 4px 12px rgba(91, 164, 230, 0.14)',
            }}
          >
            {speakerName}
          </div>
        )}

        {/* Milky-white translucent frosted dialogue box */}
        <div
          onClick={handleBoxClick}
          className="ctg-dlg-box relative rounded-2xl px-5 md:px-9 pt-6 md:pt-7 pb-9 min-h-[126px] md:min-h-[154px] backdrop-blur-md cursor-pointer transition-all"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(247,251,255,0.88) 100%)',
            border: '1.5px solid var(--ctg-border)',
            boxShadow: 'var(--ctg-shadow), inset 0 0 0 2px rgba(255,255,255,0.75)',
          }}
        >
          <p
            className="ctg-dlg-text text-[15px] md:text-[18.5px] leading-[1.8] tracking-[0.02em]"
            style={{
              fontFamily: 'var(--ctg-font-display)',
              color: line?.kind === 'narrator' ? 'var(--ctg-text-muted)' : 'var(--ctg-text)',
            }}
          >
            {isGenerating ? (
              <span className="animate-pulse">正在编织下一幕剧情……</span>
            ) : (
              <>
                {fullText.slice(0, shownLen)}
                {!isTyping && hasNextLine && (
                  <span
                    className="inline-block ml-1.5 align-middle text-xs animate-bounce"
                    style={{ color: 'var(--ctg-accent)' }}
                  >
                    ▾
                  </span>
                )}
              </>
            )}
          </p>

          {/* Subtle clean bottom-right text utility bar (always single horizontal line, never wraps) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-4 md:right-5 bottom-2 flex items-center gap-3 md:gap-5 text-[11.5px] md:text-[13px] whitespace-nowrap"
            style={{ color: 'var(--ctg-text-muted)', fontFamily: 'var(--ctg-font-display)' }}
          >
            <button type="button" onClick={onOpenBacklog} className="whitespace-nowrap shrink-0 hover:opacity-100 opacity-80 transition-opacity cursor-pointer">
              Log
            </button>
            <button
              type="button"
              onClick={onToggleAuto}
              className="whitespace-nowrap shrink-0 hover:opacity-100 transition-opacity cursor-pointer"
              style={{
                opacity: autoPlay ? 1 : 0.8,
                color: autoPlay ? 'var(--ctg-accent-text)' : undefined,
                fontWeight: autoPlay ? 600 : 400,
              }}
            >
              Auto
            </button>
            <button type="button" onClick={onTogglePlayMode} className="whitespace-nowrap shrink-0 hover:opacity-100 opacity-80 transition-opacity cursor-pointer">
              小说
            </button>
            <button type="button" onClick={onToggleHideUi} className="whitespace-nowrap shrink-0 hover:opacity-100 opacity-80 transition-opacity cursor-pointer">
              隐藏
            </button>
            <button type="button" onClick={onOpenSave} className="whitespace-nowrap shrink-0 hover:opacity-100 opacity-80 transition-opacity cursor-pointer">
              Save
            </button>
            <button type="button" onClick={onOpenLoad} className="whitespace-nowrap shrink-0 hover:opacity-100 opacity-80 transition-opacity cursor-pointer">
              Load
            </button>
            <button type="button" onClick={onOpenSettings} className="whitespace-nowrap shrink-0 hover:opacity-100 opacity-80 transition-opacity cursor-pointer">
              设置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
