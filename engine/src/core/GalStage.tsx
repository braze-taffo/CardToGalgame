import React from 'react';
import type { AssetResolver } from '../assets/asset-resolver';
import type { CharacterDef, StageSprite } from '../types/game';

interface Props {
  bgId: string;
  cgId: string | null;
  sprites: Record<string, StageSprite>;
  activeSpeakerId?: string;
  characters: CharacterDef[];
  resolver: AssetResolver;
  flashTick?: number;
  dimmed?: boolean;
  onStageClick?: () => void;
}

const POSITION_CLASS: Record<string, string> = {
  left: 'left-[22%] -translate-x-1/2',
  center: 'left-1/2 -translate-x-1/2',
  right: 'left-[78%] -translate-x-1/2',
};

export const GalStage: React.FC<Props> = ({
  bgId,
  cgId,
  sprites,
  activeSpeakerId,
  characters,
  resolver,
  flashTick,
  dimmed,
  onStageClick,
}) => {
  const bgUrl = resolver.getBackground(bgId);
  const cgUrl = resolver.getCg(cgId);
  const spriteList = Object.values(sprites);

  return (
    <div
      onClick={onStageClick}
      className="absolute inset-0 overflow-hidden select-none"
      style={{
        background:
          'linear-gradient(180deg, #dbeeff 0%, #f5f9ff 58%, #fff6f9 100%)',
      }}
    >
      {/* Background artwork layer */}
      {bgUrl && (
        <img
          key={bgUrl}
          src={bgUrl}
          alt={bgId}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />
      )}

      {/* Subtle bright air wash so pastel UI stays cohesive */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-300"
        style={{
          background: dimmed
            ? 'rgba(255, 255, 255, 0.28)'
            : 'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 65%, rgba(255,255,255,0.16) 100%)',
          backdropFilter: dimmed ? 'blur(2px)' : undefined,
        }}
      />

      {/* Transparent PNG character sprites layer */}
      {!cgUrl &&
        spriteList.map((sp) => {
          const url = resolver.getSprite(sp.charId, sp.exprId);
          const charDef = characters.find((c) => c.id === sp.charId);
          const isSpeaking = !activeSpeakerId || activeSpeakerId === sp.charId;
          const animClass =
            sp.fx === 'jump'
              ? 'ctg-anim-jump'
              : sp.fx === 'shake'
                ? 'ctg-anim-shake'
                : 'ctg-anim-breathe';

          return (
            <div
              key={`${sp.charId}-${sp.position}`}
              className={`absolute bottom-0 ${POSITION_CLASS[sp.position] || POSITION_CLASS.center} transition-all duration-300 pointer-events-none`}
              style={{
                height: '88%',
                maxHeight: '860px',
                zIndex: isSpeaking ? 20 : 12,
                filter: isSpeaking
                  ? 'drop-shadow(0 8px 24px rgba(64, 96, 136, 0.14))'
                  : 'brightness(0.95) saturate(0.88)',
                transform: `${isSpeaking ? 'scale(1)' : 'scale(0.97)'}`,
              }}
            >
              {url ? (
                <img
                  key={`${sp.charId}-${sp.exprId}-${sp.fxTick}`}
                  src={url}
                  alt={charDef?.name || sp.charId}
                  className={`h-full w-auto max-w-none object-contain object-bottom ${animClass}`}
                />
              ) : (
                <div
                  className="mb-36 px-5 py-3 rounded-2xl text-sm backdrop-blur-md"
                  style={{
                    background: 'var(--ctg-surface)',
                    border: '1.5px solid var(--ctg-border)',
                    color: 'var(--ctg-text)',
                  }}
                >
                  {charDef?.name || sp.charId} · [{sp.exprId}]
                </div>
              )}
            </div>
          );
        })}

      {/* Fullscreen Event CG Layer */}
      {cgUrl && (
        <div className="absolute inset-0 z-25 bg-white/40 backdrop-blur-sm flex items-center justify-center ctg-anim-fade">
          <img
            src={cgUrl}
            alt={cgId || 'Event CG'}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Subtle bright flash effect */}
      {flashTick && flashTick > 0 ? (
        <div
          key={flashTick}
          className="absolute inset-0 z-30 bg-white pointer-events-none ctg-anim-flash"
        />
      ) : null}
    </div>
  );
};
