import React from 'react';
import { MapPin, X } from 'lucide-react';
import type { AssetResolver } from '../assets/asset-resolver';
import type { GameConfig, GameState } from '../types/game';

interface Props {
  config: GameConfig;
  state: GameState;
  resolver: AssetResolver;
  onTravel: (locationId: string, locationName: string) => void;
  onClose: () => void;
}

export const MapPanel: React.FC<Props> = ({ config, state, resolver, onTravel, onClose }) => {
  const mapImg = resolver.getMapImage();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ background: 'rgba(39, 54, 73, 0.24)' }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-3xl overflow-hidden ctg-anim-fade"
        style={{
          background: 'var(--ctg-surface-strong)',
          border: '1.5px solid var(--ctg-border)',
          boxShadow: 'var(--ctg-shadow)',
        }}
      >
        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{ borderColor: 'var(--ctg-border-soft)' }}
        >
          <span className="text-base font-semibold flex items-center gap-2" style={{ fontFamily: 'var(--ctg-font-display)' }}>
            <MapPin className="w-4 h-4" style={{ color: 'var(--ctg-accent)' }} />
            区域地图 · 选择前往地点
          </span>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" style={{ color: 'var(--ctg-text-muted)' }} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto ctg-scrollbar flex flex-col gap-5">
          {/* Interactive illustrated map image if available */}
          {mapImg && (
            <div
              className="relative w-full aspect-[16/9] rounded-2xl overflow-hidden"
              style={{ border: '1px solid var(--ctg-border-soft)' }}
            >
              <img src={mapImg} alt="Area Map" className="w-full h-full object-cover" />
              {config.locations.map((loc) => {
                if (typeof loc.mapX !== 'number' || typeof loc.mapY !== 'number') return null;
                const isHere = loc.id === state.locationId;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      onTravel(loc.id, loc.name);
                      onClose();
                    }}
                    style={{
                      left: `${loc.mapX}%`,
                      top: `${loc.mapY}%`,
                      background: isHere ? 'var(--ctg-secondary)' : 'rgba(255,255,255,0.94)',
                      color: isHere ? '#fff' : 'var(--ctg-text)',
                      border: '1.5px solid var(--ctg-border)',
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1 rounded-full text-xs font-medium shadow-md hover:scale-105 transition-transform cursor-pointer"
                  >
                    {loc.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Location cards with real background previews */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {config.locations.map((loc) => {
              const bg = resolver.getBackground(loc.defaultBg || loc.id);
              const isHere = loc.id === state.locationId;
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    onTravel(loc.id, loc.name);
                    onClose();
                  }}
                  className="text-left rounded-2xl overflow-hidden transition-all hover:-translate-y-0.5 cursor-pointer"
                  style={{
                    background: 'var(--ctg-surface-soft)',
                    border: `1.5px solid ${isHere ? 'var(--ctg-accent)' : 'var(--ctg-border-soft)'}`,
                  }}
                >
                  <div className="h-28 w-full overflow-hidden bg-sky-50 relative">
                    {bg && <img src={bg} alt={loc.name} className="w-full h-full object-cover" />}
                    {isHere && (
                      <span
                        className="absolute top-2 right-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-white"
                        style={{ background: 'var(--ctg-accent)' }}
                      >
                        当前所在
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-semibold mb-0.5" style={{ fontFamily: 'var(--ctg-font-display)' }}>
                      {loc.name}
                    </div>
                    {loc.description && (
                      <p className="text-xs line-clamp-2" style={{ color: 'var(--ctg-text-muted)' }}>
                        {loc.description}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
