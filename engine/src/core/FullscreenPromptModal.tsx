import React from 'react';
import { Maximize2 } from 'lucide-react';

interface Props {
  onAccept: () => void;
  onDismiss: () => void;
}

/**
 * Mobile landscape fullscreen confirmation modal (inspired by reference screenshot 4).
 */
export const FullscreenPromptModal: React.FC<Props> = ({ onAccept, onDismiss }) => (
  <div
    className="fixed inset-0 z-[95] flex items-center justify-center p-5 backdrop-blur-md"
    style={{ background: 'rgba(39, 54, 73, 0.30)' }}
  >
    <div
      className="w-full max-w-md rounded-[28px] p-6 flex items-center gap-5 ctg-anim-fade"
      style={{
        background: 'rgba(255, 255, 255, 0.96)',
        border: '1.5px solid var(--ctg-border)',
        boxShadow: '0 20px 44px rgba(42, 72, 108, 0.22)',
      }}
    >
      <div
        className="hidden sm:flex w-24 h-24 rounded-2xl shrink-0 items-center justify-center"
        style={{
          background: 'linear-gradient(135deg, #eef6ff 0%, #fff4f8 100%)',
          border: '2px solid var(--ctg-border)',
        }}
      >
        <Maximize2 className="w-9 h-9" style={{ color: 'var(--ctg-accent)' }} />
      </div>

      <div className="flex-1 min-w-0">
        <span
          className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider text-white mb-1.5"
          style={{ background: '#f48ca8' }}
        >
          TIPS
        </span>
        <h3 className="text-lg font-bold mb-1" style={{ color: '#f27c9d' }}>
          进入全屏模式？
        </h3>
        <div className="w-10 h-0.5 rounded-full mb-2.5" style={{ background: '#8cdbc7' }} />
        <p className="text-xs leading-relaxed mb-4" style={{ color: '#475569' }}>
          检测到你正在使用移动设备，开启浏览器原生全屏可隐藏地址栏，获得更沉浸、流畅的游戏体验！
        </p>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onDismiss}
            className="px-4 py-2 rounded-full text-xs font-medium cursor-pointer"
            style={{ background: '#f1f5f9', color: '#64748b' }}
          >
            不，谢谢
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="px-5 py-2 rounded-full text-xs font-bold text-white cursor-pointer shadow-sm"
            style={{ background: 'linear-gradient(90deg, #f48ca8 0%, #f67294 100%)' }}
          >
            立即开启
          </button>
        </div>
      </div>
    </div>
  </div>
);
