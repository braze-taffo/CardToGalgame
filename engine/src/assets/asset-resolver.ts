import type { AssetsMap } from '../types/game';

export class AssetResolver {
  private urlMap: Record<string, string>;
  private assets: AssetsMap;

  constructor(assets: AssetsMap, cachedUrlMap: Record<string, string>) {
    this.assets = assets || {};
    this.urlMap = cachedUrlMap || {};
  }

  resolvePath(relPath?: string): string | null {
    if (!relPath) return null;
    const clean = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (this.urlMap[clean]) return this.urlMap[clean];
    return null;
  }

  getTitleBg(): string | null {
    const direct = this.resolvePath(this.assets.titleBg);
    if (direct) return direct;
    const firstBg = Object.values(this.assets.backgrounds || {})[0];
    return this.resolvePath(firstBg);
  }

  getBackground(bgId?: string): string | null {
    if (!bgId) return this.getTitleBg();
    const rel = this.assets.backgrounds?.[bgId];
    const resolved = this.resolvePath(rel);
    if (resolved) return resolved;
    // Never flash titleBg over an active scene when switching maps if another background exists
    const firstSceneBg = Object.values(this.assets.backgrounds || {})
      .map((p) => this.resolvePath(p))
      .find(Boolean);
    return firstSceneBg || this.getTitleBg();
  }

  getCg(cgId?: string | null): string | null {
    if (!cgId) return null;
    return this.resolvePath(this.assets.cgs?.[cgId]);
  }

  getSprite(charId: string, exprId?: string): string | null {
    const charSprites = this.assets.sprites?.[charId];
    if (!charSprites) return null;
    const targetRel =
      (exprId && charSprites[exprId]) ||
      charSprites.normal ||
      charSprites.default ||
      Object.values(charSprites)[0];
    return this.resolvePath(targetRel);
  }

  getAvatar(charId: string): string | null {
    return this.resolvePath(this.assets.avatars?.[charId]) || this.getSprite(charId, 'normal');
  }

  getMapImage(): string | null {
    return this.resolvePath(this.assets.mapImage);
  }

  getItemIcon(itemId: string): string | null {
    return this.resolvePath(this.assets.items?.[itemId]);
  }

  getChibi(charId: string): string | null {
    return this.resolvePath(this.assets.chibi?.[charId]) || this.getAvatar(charId);
  }

  getUiAsset(key: string): string | null {
    return this.resolvePath(this.assets.ui?.[key]);
  }

  getBgm(bgmId: string): string | null {
    return this.resolvePath(this.assets.audio?.bgm?.[bgmId]);
  }

  getSfx(sfxId: string): string | null {
    return this.resolvePath(this.assets.audio?.sfx?.[sfxId]);
  }

  getLoadedCount(): number {
    return Object.keys(this.urlMap).length;
  }
}
