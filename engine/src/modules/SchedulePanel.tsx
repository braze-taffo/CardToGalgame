import React from 'react';
import { Calendar, CloudSun, X } from 'lucide-react';
import type { GameConfig, GameState } from '../types/game';

interface Props {
  config: GameConfig;
  state: GameState;
  onTriggerSlot: (slotTitle: string, locationId: string) => void;
  onClose: () => void;
}

export const SchedulePanel: React.FC<Props> = ({ config, state, onTriggerSlot, onClose }) => {
  const { morningReport, scheduleSlots } = state.moduleData;

  return (
    <div
      className="fixed top-4 right-4 bottom-4 w-[360px] max-w-[92vw] z-45 rounded-3xl flex flex-col overflow-hidden backdrop-blur-md ctg-anim-fade"
      style={{
        background: 'rgba(255, 255, 255, 0.94)',
        border: '1.5px solid var(--ctg-border)',
        boxShadow: 'var(--ctg-shadow)',
      }}
    >
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--ctg-border-soft)' }}
      >
        <span className="text-sm font-semibold flex items-center gap-1.5" style={{ fontFamily: 'var(--ctg-font-display)' }}>
          <Calendar className="w-4 h-4" style={{ color: 'var(--ctg-accent)' }} />
          日程排期与晨间简报
        </span>
        <button type="button" onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 cursor-pointer">
          <X className="w-4 h-4" style={{ color: 'var(--ctg-text-muted)' }} />
        </button>
      </div>

      <div className="p-4 overflow-y-auto ctg-scrollbar flex flex-col gap-4">
        {/* Morning briefing */}
        <div
          className="rounded-2xl p-4"
          style={{
            background: 'var(--ctg-surface-soft)',
            border: '1px solid var(--ctg-border-soft)',
          }}
        >
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold flex items-center gap-1" style={{ color: 'var(--ctg-accent-text)' }}>
              <CloudSun className="w-3.5 h-3.5" />
              {morningReport.headline}
            </span>
            <span style={{ color: 'var(--ctg-text-muted)' }}>{morningReport.weather}</span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ctg-text-muted)' }}>
            {morningReport.rumor}
          </p>
        </div>

        {/* Schedule slots */}
        <div className="flex flex-col gap-2.5">
          <div className="text-xs font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
            今日可前往行程（点击直接进入剧情）
          </div>
          {scheduleSlots.length === 0 ? (
            <p className="text-xs py-4 text-center" style={{ color: 'var(--ctg-text-muted)' }}>
              当前暂无固定排期，可自由推进主线剧情。
            </p>
          ) : (
            scheduleSlots.map((slot) => {
              const loc = config.locations.find((l) => l.id === slot.location_id);
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    onTriggerSlot(slot.title, slot.location_id);
                    onClose();
                  }}
                  className="text-left rounded-2xl p-3.5 transition-all hover:-translate-y-0.5 cursor-pointer"
                  style={{
                    background: 'rgba(255,255,255,0.92)',
                    border: `1px solid ${slot.urgent ? 'var(--ctg-secondary)' : 'var(--ctg-border-soft)'}`,
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-semibold" style={{ color: 'var(--ctg-accent-text)' }}>
                      {slot.time}
                    </span>
                    <span style={{ color: 'var(--ctg-text-muted)' }}>{loc?.name || slot.location_id}</span>
                  </div>
                  <div className="text-sm font-medium mb-1">{slot.title}</div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--ctg-text-muted)' }}>
                    {slot.preview}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
