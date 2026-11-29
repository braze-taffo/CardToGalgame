import React, { useRef, useState } from 'react';
import { Download, FolderArchive, LogOut, RefreshCw, Server } from 'lucide-react';
import type { DownloadProgress } from '../assets/pack-downloader';
import type { PackManifest } from '../types/game';

interface Props {
  title: string;
  subtitle?: string;
  previewBgUrl?: string;
  manifest: PackManifest | null;
  progress: DownloadProgress;
  customUrl: string;
  onStartDownload: (urlOverride?: string) => void;
  onImportLocalZip: (file: File) => void;
  onSkipPreview: () => void;
  onExitToTavern?: () => void;
}

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Full-bleed gallery loading screen (inspired by reference screenshot 6):
 * displays hero artwork fullscreen with a crisp bottom-left big percentage readout
 * while streaming and unpacking the remote .zip asset pack into IndexedDB.
 */
export const PackDownloadOverlay: React.FC<Props> = ({
  title,
  previewBgUrl,
  manifest,
  progress,
  customUrl,
  onStartDownload,
  onImportLocalZip,
  onSkipPreview,
  onExitToTavern,
}) => {
  const [mirrorUrl, setMirrorUrl] = useState(customUrl || manifest?.zipUrl || '');
  const [showMirror, setShowMirror] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pct =
    progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.loadedBytes / progress.totalBytes) * 100))
      : progress.phase === 'ready'
        ? 100
        : 0;

  const isBusy =
    progress.phase === 'checking' ||
    progress.phase === 'downloading' ||
    progress.phase === 'unpacking' ||
    progress.phase === 'caching';

  const phaseLabel =
    progress.phase === 'downloading'
      ? '远程美术资产包下载中'
      : progress.phase === 'unpacking'
        ? '资源解压中'
        : progress.phase === 'caching'
          ? '写入本地高速缓存中'
          : progress.phase === 'checking'
            ? '正在检测远程资源清单'
            : progress.message;

  return (
    <div
      className="relative w-full h-full min-h-[100dvh] overflow-hidden select-none flex flex-col justify-between p-6 md:p-10"
      style={{
        background:
          'linear-gradient(135deg, var(--ctg-bg-base) 0%, var(--ctg-bg-accent) 55%, #f4fbf8 100%)',
      }}
    >
      {previewBgUrl && (
        <img
          src={previewBgUrl}
          alt="Loading artwork"
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Clean bright-to-soft bottom readability veil */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.06) 45%, rgba(30,45,65,0.58) 100%)',
        }}
      />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div
          className="px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md"
          style={{
            background: 'rgba(255,255,255,0.88)',
            border: '1px solid var(--ctg-border)',
            color: 'var(--ctg-text)',
          }}
        >
          {title} {manifest?.version ? `· v${manifest.version}` : ''}
        </div>
        {onExitToTavern && (
          <button
            type="button"
            onClick={onExitToTavern}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md cursor-pointer"
            style={{
              background: 'rgba(255,255,255,0.88)',
              border: '1px solid var(--ctg-border)',
              color: 'var(--ctg-text)',
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            返回酒馆
          </button>
        )}
      </div>

      {/* Bottom commercial Galgame style big % readout & sleek progress */}
      <div className="relative z-10 w-full max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-3 text-white">
          <div>
            <div className="text-[11px] tracking-[0.22em] opacity-85 uppercase mb-0.5">
              // ASSET PACK LOADER · {manifest ? `${manifest.fileCount} FILES` : 'INIT'}
            </div>
            <div className="text-5xl md:text-6xl font-bold tabular-nums leading-none drop-shadow">
              {pct}%
            </div>
          </div>
          <div className="text-right text-xs md:text-sm opacity-95 drop-shadow">
            <div className="font-semibold">{phaseLabel}</div>
            <div className="text-xs opacity-85 tabular-nums mt-0.5">
              {formatMb(progress.loadedBytes)} / {formatMb(progress.totalBytes || manifest?.totalBytes || 0)}
              {progress.speedBps > 0 ? ` · ${formatMb(progress.speedBps)}/s` : ''}
            </div>
          </div>
        </div>

        {/* Sleek bright progress bar */}
        <div className="w-full h-2 rounded-full overflow-hidden mb-4 bg-white/30 backdrop-blur-sm">
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, #93d5ff 0%, #ffffff 55%, #f9b4c8 100%)',
            }}
          />
        </div>

        {/* Controls shown cleanly if error or user wants mirror / local zip */}
        <div className="flex flex-wrap items-center gap-2.5">
          {progress.phase === 'error' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onStartDownload(mirrorUrl.trim() || undefined)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
              style={{ background: 'var(--ctg-accent)' }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重试下载
            </button>
          )}
          {!isBusy && progress.phase !== 'error' && (
            <button
              type="button"
              onClick={() => onStartDownload(mirrorUrl.trim() || undefined)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
              style={{ background: 'var(--ctg-accent)' }}
            >
              <Download className="w-3.5 h-3.5" />
              开始下载
            </button>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium backdrop-blur-md cursor-pointer disabled:opacity-50"
            style={{ background: 'rgba(255,255,255,0.88)', color: 'var(--ctg-text)' }}
          >
            <FolderArchive className="w-3.5 h-3.5" />
            导入本地 .zip
          </button>
          <button
            type="button"
            onClick={() => setShowMirror((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs text-white/90 hover:text-white cursor-pointer"
          >
            <Server className="w-3.5 h-3.5" />
            更换远程源
          </button>
          {progress.phase === 'error' && (
            <button
              type="button"
              onClick={onSkipPreview}
              className="ml-auto text-xs text-white/90 underline cursor-pointer"
            >
              跳过并直接进入界面
            </button>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportLocalZip(file);
          }}
        />

        {showMirror && (
          <div className="mt-3 max-w-lg">
            <input
              type="text"
              value={mirrorUrl}
              onChange={(e) => setMirrorUrl(e.target.value)}
              placeholder="https://cdn.example.com/slug/slug-assets.zip"
              className="w-full px-3.5 py-2 rounded-xl text-xs outline-none"
              style={{
                background: 'rgba(255,255,255,0.94)',
                border: '1px solid var(--ctg-border)',
                color: 'var(--ctg-text)',
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
