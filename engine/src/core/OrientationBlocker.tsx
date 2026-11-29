import React from 'react';
import { LogOut, RotateCw } from 'lucide-react';

interface Props {
  onContinuePortrait: () => void;
  onExitToTavern: () => void;
}

/**
 * Bright pastel portrait orientation guard (inspired by reference screenshot 3).
 * Guides mobile players to rotate to landscape for the 16:9 visual novel stage,
 * while still providing clean escape buttons so nobody gets stuck.
 */
export const OrientationBlocker: React.FC<Props> = ({
  onContinuePortrait,
  onExitToTavern,
}) => (
  <div
    className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 select-none"
    style={{
      background:
        'linear-gradient(165deg, #8fd3f4 0%, #a5e3dc 100%)',
      backgroundImage:
        'radial-gradient(rgba(255,255,255,0.28) 2px, transparent 2px), linear-gradient(165deg, #8fd3f4 0%, #9ee2db 100%)',
      backgroundSize: '22px 22px, 100% 100%',
    }}
  >
    <div className="relative w-full max-w-xs">
      {/* Floating TIPS tag */}
      <div
        className="absolute -top-4 -left-2 z-10 px-4 py-1 rounded-full text-xs font-extrabold tracking-wider -rotate-6 shadow-sm"
        style={{
          background: '#ffe57f',
          color: '#3b3329',
          border: '2px solid #ffffff',
        }}
      >
        TIPS
      </div>

      <div
        className="rounded-[28px] px-7 py-9 text-center"
        style={{
          background: 'rgba(255, 255, 255, 0.96)',
          boxShadow: '0 18px 40px rgba(42, 92, 120, 0.18)',
        }}
      >
        <div
          className="w-24 h-24 mx-auto mb-5 rounded-3xl flex items-center justify-center"
          style={{
            background: '#f8fbff',
            border: '2px solid #e2ecf6',
          }}
        >
          <RotateCw className="w-10 h-10 animate-spin" style={{ color: '#5ba4e6', animationDuration: '5s' }} />
        </div>

        <h2
          className="text-xl font-bold mb-2"
          style={{ color: '#f28aa8' }}
        >
          请横置设备
        </h2>
        <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ background: '#8cdbc7' }} />
        <p className="text-sm font-semibold mb-1.5" style={{ color: '#2b3a4e' }}>
          当前为竖屏模式
        </p>
        <p className="text-xs leading-relaxed mb-6" style={{ color: '#64748b' }}>
          请开启系统「自动旋转」并将手机横置，以获得最佳 16:9 日式 Galgame 全屏演出体验！
        </p>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onContinuePortrait}
            className="w-full py-2.5 rounded-full text-xs font-medium cursor-pointer"
            style={{
              background: '#eef6ff',
              color: '#2b6cb0',
              border: '1px solid #bfdbfe',
            }}
          >
            暂时继续竖屏浏览
          </button>
          <button
            type="button"
            onClick={onExitToTavern}
            className="inline-flex items-center justify-center gap-1.5 py-2 text-xs cursor-pointer"
            style={{ color: '#64748b' }}
          >
            <LogOut className="w-3.5 h-3.5" />
            返回酒馆对话
          </button>
        </div>
      </div>
    </div>
  </div>
);
