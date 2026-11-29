import { unzip } from 'fflate';
import type { PackManifest } from '../types/game';
import { saveUnpackedPack } from './pack-cache';

export interface DownloadProgress {
  phase: 'checking' | 'downloading' | 'unpacking' | 'caching' | 'ready' | 'error';
  loadedBytes: number;
  totalBytes: number;
  speedBps: number;
  message: string;
}

function guessMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.json')) return 'application/json';
  return 'application/octet-stream';
}

export async function fetchPackManifest(manifestUrl: string): Promise<PackManifest> {
  const res = await fetch(manifestUrl, { mode: 'cors', cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`拉取资源包清单失败 (HTTP ${res.status}): ${manifestUrl}`);
  }
  return (await res.json()) as PackManifest;
}

function unzipAsync(data: Uint8Array): Promise<Record<string, Uint8Array>> {
  return new Promise((resolve, reject) => {
    unzip(data, (err, files) => {
      if (err) reject(err);
      else resolve(files);
    });
  });
}

export async function downloadAndCacheRemotePack(
  manifest: PackManifest,
  zipUrlOverride: string | null,
  onProgress: (p: DownloadProgress) => void
): Promise<void> {
  const zipUrl = zipUrlOverride || manifest.zipUrl || `./${manifest.zipFile}`;
  onProgress({
    phase: 'downloading',
    loadedBytes: 0,
    totalBytes: manifest.totalBytes || 0,
    speedBps: 0,
    message: `正在从远程服务器下载美术资产包 (${manifest.zipFile})…`,
  });

  const res = await fetch(zipUrl, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`下载资产包失败 (HTTP ${res.status}): ${zipUrl}`);
  }

  const headerLen = Number(res.headers.get('content-length') || 0);
  const totalBytes = headerLen || manifest.totalBytes || 0;
  const startedAt = performance.now();

  let fullBytes: Uint8Array;
  if (res.body) {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        const elapsedSec = Math.max(0.05, (performance.now() - startedAt) / 1000);
        onProgress({
          phase: 'downloading',
          loadedBytes: loaded,
          totalBytes: Math.max(totalBytes, loaded),
          speedBps: loaded / elapsedSec,
          message: `正在下载远程资产包…`,
        });
      }
    }

    fullBytes = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      fullBytes.set(c, offset);
      offset += c.byteLength;
    }
  } else {
    fullBytes = new Uint8Array(await res.arrayBuffer());
  }

  await unpackZipBytesToCache(manifest.slug, manifest.version, manifest.sha256, fullBytes, onProgress);
}

export async function importLocalZipPack(
  slug: string,
  file: File,
  onProgress: (p: DownloadProgress) => void
): Promise<void> {
  onProgress({
    phase: 'unpacking',
    loadedBytes: file.size,
    totalBytes: file.size,
    speedBps: 0,
    message: `正在读取本地资产包 ${file.name}…`,
  });
  const bytes = new Uint8Array(await file.arrayBuffer());
  await unpackZipBytesToCache(slug, `local-${Date.now()}`, `local-${file.size}`, bytes, onProgress);
}

async function unpackZipBytesToCache(
  slug: string,
  version: string,
  sha256: string,
  zipBytes: Uint8Array,
  onProgress: (p: DownloadProgress) => void
): Promise<void> {
  onProgress({
    phase: 'unpacking',
    loadedBytes: zipBytes.byteLength,
    totalBytes: zipBytes.byteLength,
    speedBps: 0,
    message: '正在解压美术资源包（立绘 / 背景 / CG）…',
  });

  const unzipped = await unzipAsync(zipBytes);
  const files: Array<{ path: string; blob: Blob }> = [];
  for (const [entryPath, data] of Object.entries(unzipped)) {
    if (entryPath.endsWith('/')) continue;
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    files.push({ path: entryPath, blob: new Blob([copy], { type: guessMime(entryPath) }) });
  }

  onProgress({
    phase: 'caching',
    loadedBytes: zipBytes.byteLength,
    totalBytes: zipBytes.byteLength,
    speedBps: 0,
    message: `正在写入本地 IndexedDB 缓存（共 ${files.length} 个资源）…`,
  });

  await saveUnpackedPack(
    {
      slug,
      version,
      sha256,
      totalBytes: zipBytes.byteLength,
      fileCount: files.length,
      cachedAt: new Date().toISOString(),
    },
    files
  );

  onProgress({
    phase: 'ready',
    loadedBytes: zipBytes.byteLength,
    totalBytes: zipBytes.byteLength,
    speedBps: 0,
    message: '资产包缓存就绪',
  });
}
