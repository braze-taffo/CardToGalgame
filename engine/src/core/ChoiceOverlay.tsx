import React, { useState } from 'react';
import { Send } from 'lucide-react';
import type { GalChoice } from '../types/game';

interface Props {
  choices: GalChoice[];
  isGenerating: boolean;
  onSelectChoice: (actionText: string) => void;
}

export const ChoiceOverlay: React.FC<Props> = ({
  choices,
  isGenerating,
  onSelectChoice,
}) => {
  const [customInput, setCustomInput] = useState('');

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = customInput.trim();
    if (!text || isGenerating) return;
    setCustomInput('');
    onSelectChoice(text);
  };

  return (
    <div className="ctg-choice-wrap fixed inset-x-4 top-[58px] bottom-[174px] z-35 flex flex-col items-center justify-center pointer-events-none">
      <div className="ctg-choice-stack w-full max-w-xl max-h-full overflow-y-auto ctg-scrollbar py-1 flex flex-col gap-2.5 pointer-events-auto ctg-anim-fade">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={isGenerating}
            onClick={() => onSelectChoice(c.text)}
            className="ctg-choice-btn w-full px-5 py-3 rounded-2xl text-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer disabled:opacity-50 backdrop-blur-md"
            style={{
              background: 'rgba(255, 255, 255, 0.90)',
              border: '1.5px solid var(--ctg-border)',
              color: 'var(--ctg-text)',
              fontFamily: 'var(--ctg-font-display)',
              boxShadow: '0 8px 24px rgba(74, 114, 160, 0.12), inset 0 0 0 1.5px rgba(255,255,255,0.7)',
            }}
          >
            <div className="ctg-choice-title text-base md:text-lg leading-snug">{c.text}</div>
            {c.hint && (
              <div className="ctg-choice-hint text-xs mt-0.5" style={{ color: 'var(--ctg-text-muted)' }}>
                {c.hint}
              </div>
            )}
          </button>
        ))}

        {/* Optional free player input bar */}
        <form
          onSubmit={handleCustomSubmit}
          className="ctg-choice-form mt-0.5 flex items-center gap-2 rounded-full px-4 py-1.5 backdrop-blur-md"
          style={{
            background: 'rgba(255, 255, 255, 0.88)',
            border: '1px solid var(--ctg-border-soft)',
            boxShadow: '0 6px 18px rgba(74, 114, 160, 0.08)',
          }}
        >
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            disabled={isGenerating}
            placeholder="或直接输入你的自定义对话 / 行动……"
            className="flex-1 bg-transparent text-xs md:text-sm outline-none px-1"
            style={{ color: 'var(--ctg-text)' }}
          />
          <button
            type="submit"
            disabled={isGenerating || !customInput.trim()}
            className="inline-flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-full transition-opacity disabled:opacity-40 cursor-pointer shrink-0"
            style={{ background: 'var(--ctg-accent)', color: '#fff' }}
            aria-label="发送自定义行动"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
