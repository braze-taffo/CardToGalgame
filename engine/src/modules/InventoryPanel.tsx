import React from 'react';
import { Package, X } from 'lucide-react';
import type { AssetResolver } from '../assets/asset-resolver';
import type { GameState } from '../types/game';

interface Props {
  state: GameState;
  resolver: AssetResolver;
  onUseItem: (itemName: string) => void;
  onClose: () => void;
}

const CAT_LABEL: Record<string, string> = {
  clue: '线索',
  consumable: '消耗品',
  keepsake: '纪念品',
  equipment: '物品',
};

export const InventoryPanel: React.FC<Props> = ({ state, resolver, onUseItem, onClose }) => {
  const items = state.moduleData.items || [];

  return (
    <div
      className="fixed top-4 right-4 bottom-4 w-[350px] max-w-[92vw] z-45 rounded-3xl flex flex-col overflow-hidden backdrop-blur-md ctg-anim-fade"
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
          <Package className="w-4 h-4" style={{ color: 'var(--ctg-accent)' }} />
          随身物品与关键线索
        </span>
        <button type="button" onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 cursor-pointer">
          <X className="w-4 h-4" style={{ color: 'var(--ctg-text-muted)' }} />
        </button>
      </div>

      <div className="p-4 overflow-y-auto ctg-scrollbar flex flex-col gap-3">
        {items.length === 0 ? (
          <p className="text-xs text-center py-8" style={{ color: 'var(--ctg-text-muted)' }}>
            背包目前还是空的，推进剧情即可获得关键线索或物品。
          </p>
        ) : (
          items.map((item) => {
            const iconImg = resolver.getItemIcon(item.id);
            return (
              <div
                key={item.id}
                className="rounded-2xl p-3.5 flex gap-3 items-start"
                style={{
                  background: 'var(--ctg-surface-soft)',
                  border: '1px solid var(--ctg-border-soft)',
                }}
              >
                <div
                  className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center overflow-hidden"
                  style={{
                    background: 'rgba(255,255,255,0.9)',
                    border: '1px solid var(--ctg-border-soft)',
                  }}
                >
                  {iconImg ? (
                    <img src={iconImg} alt={item.name} className="w-10 h-10 object-contain" />
                  ) : (
                    <span className="text-lg">{item.icon || '✦'}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="text-sm font-semibold truncate">{item.name}</span>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full shrink-0"
                      style={{ background: 'var(--ctg-accent-soft)', color: 'var(--ctg-accent-text)' }}
                    >
                      {CAT_LABEL[item.category] || '物品'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed mb-2" style={{ color: 'var(--ctg-text-muted)' }}>
                    {item.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onUseItem(item.name);
                      onClose();
                    }}
                    className="text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--ctg-accent-text)' }}
                  >
                    在当前场景出示 / 使用 →
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
