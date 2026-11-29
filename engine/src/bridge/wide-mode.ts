/**
 * SillyTavern / Tavern Helper (JS-Slash-Runner) true fullscreen controller.
 *
 * Why targeting `iframe` alone fails in SillyTavern:
 * SillyTavern places `#top-bar`, `#top-settings-holder`, `#form_sheld` (and its QR bar),
 * `#sheld`, `#chat`, `.mes`, and `.TH-render` in separate stacking contexts with fixed
 * top offsets (`--topBarBlockSize`).
 *
 * Proper Tavern Helper pattern:
 * Scope a single `<style>` tag in `window.parent.document.head` to `body:has(#<iframeId>)`
 * (or `[data-ctg-iframe-id]`) that:
 * - In `preview` mode: ensures the inline Launcher Card iframe has enough height so the
 *   "进入全屏游戏" button is never clipped by SillyTavern's message bubble.
 * - In `wide` mode: hides `#top-bar`, `#top-settings-holder`, `#form_sheld`, avatars,
 *   swipe arrows, and expands `#sheld`, `#chat`, `.mes`, `.mes_block`, `.TH-render`, and
 *   the iframe itself to true edge-to-edge `100vw × 100dvh` (`100svh/100dvh`).
 * - On `exitWideMode()`: atomically removes/reverts that single `<style>` tag, restoring
 *   100% of SillyTavern's UI cleanly with zero leftover inline styles.
 */

const STYLE_ID = 'ctg-wide-mode-style';
const FALLBACK_IFRAME_ID = 'ctg-game-iframe';

function getParentContext(): { parentDoc: Document; frameEl: HTMLElement; iframeId: string } | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!window.frameElement || !window.parent || window.parent === window) return null;
    const parentDoc = window.parent.document;
    if (!parentDoc || !parentDoc.head) return null;
    const frameEl = window.frameElement as HTMLElement;
    if (!frameEl.id) {
      frameEl.id = `${FALLBACK_IFRAME_ID}-${Date.now()}`;
    }
    return { parentDoc, frameEl, iframeId: frameEl.id };
  } catch {
    return null;
  }
}

function escapeId(id: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(id);
  }
  return id.replace(/([^\w-])/g, '\\$1');
}

function getOrCreateParentStyle(parentDoc: Document): HTMLStyleElement {
  let styleEl = parentDoc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = parentDoc.createElement('style');
    styleEl.id = STYLE_ID;
    parentDoc.head.appendChild(styleEl);
  }
  return styleEl;
}

export function isInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function isTouchMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  return Boolean(coarse || ua);
}

/**
 * Applied while on the inline Launcher Card so SillyTavern's iframe height
 * fits the entire card including the bottom "进入全屏游戏" button cleanly.
 */
export function applyPreviewIframeSizing(heightPx = 540): void {
  const ctx = getParentContext();
  if (!ctx) return;
  const { parentDoc, iframeId } = ctx;
  const esc = escapeId(iframeId);
  const styleEl = getOrCreateParentStyle(parentDoc);
  styleEl.dataset.mode = 'preview';
  styleEl.textContent = `
    #${esc} {
      width: 100% !important;
      min-height: ${heightPx}px !important;
      height: ${heightPx}px !important;
      border: 0 !important;
      display: block !important;
    }
  `;
}

/**
 * True SillyTavern fullscreen takeover: hides top bar, settings bar, bottom input/QR form,
 * chat chrome, avatars, and expands #sheld + #chat + message + iframe to edge-to-edge 100vw x 100dvh.
 */
export function enterWideMode(): boolean {
  const ctx = getParentContext();
  if (!ctx) return false;
  const { parentDoc, iframeId } = ctx;
  const esc = escapeId(iframeId);
  const scope = `body:has(#${esc})`;

  const styleEl = getOrCreateParentStyle(parentDoc);
  styleEl.dataset.mode = 'wide';
  styleEl.textContent = `
    html:has(#${esc}),
    ${scope} {
      overflow: hidden !important;
      margin: 0 !important;
      padding: 0 !important;
      overscroll-behavior: none !important;
      --topBarBlockSize: 0px !important;
    }

    /* Hide all SillyTavern chrome bars, quick replies, drawers, avatars, and swipes */
    ${scope} #top-bar,
    ${scope} #top-settings-holder,
    ${scope} #form_sheld,
    ${scope} #send_form,
    ${scope} #qr--bar,
    ${scope} #left-nav-panel,
    ${scope} #right-nav-panel,
    ${scope} #movingDivs,
    ${scope} #sheld .mes:not(:has(#${esc})),
    ${scope} .mes:has(#${esc}) .mesAvatarWrapper,
    ${scope} .mes:has(#${esc}) .ch_name,
    ${scope} .mes:has(#${esc}) .mes_buttons,
    ${scope} .mes:has(#${esc}) .extraMesButtons,
    ${scope} .mes:has(#${esc}) .swipe_left,
    ${scope} .mes:has(#${esc}) .swipe_right,
    ${scope} .mes:has(#${esc}) .swipes-counter,
    ${scope} .mes:has(#${esc}) .mesIDDisplay,
    ${scope} .mes:has(#${esc}) .tokenCounterDisplay,
    ${scope} .TH-render:not(:has(> #${esc})) {
      display: none !important;
    }

    /* Expand SillyTavern container chain to true 100vw x 100dvh with zero margins/padding */
    ${scope} #sheld {
      position: fixed !important;
      inset: 0 !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 100vw !important;
      max-width: 100vw !important;
      height: 100dvh !important;
      max-height: 100dvh !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      z-index: 99999 !important;
      overflow: hidden !important;
      transform: none !important;
    }

    ${scope} #chat,
    ${scope} .mes:has(#${esc}),
    ${scope} .mes_block:has(#${esc}),
    ${scope} .mes_text:has(#${esc}),
    ${scope} .TH-render:has(> #${esc}) {
      position: static !important;
      width: 100vw !important;
      max-width: 100vw !important;
      height: 100dvh !important;
      max-height: 100dvh !important;
      min-height: 100dvh !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 0 !important;
      background: transparent !important;
      overflow: hidden !important;
      box-shadow: none !important;
      transform: none !important;
    }

    /* Edge-to-edge game iframe */
    #${esc} {
      position: fixed !important;
      inset: 0 !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 100vw !important;
      min-width: 100vw !important;
      max-width: 100vw !important;
      height: 100dvh !important;
      min-height: 100dvh !important;
      max-height: 100dvh !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 0 !important;
      z-index: 2147483000 !important;
      display: block !important;
    }
  `;

  return true;
}

export function exitWideMode(restorePreview = true): void {
  exitBrowserFullscreen();
  const ctx = getParentContext();
  if (!ctx) return;
  if (restorePreview) {
    applyPreviewIframeSizing(540);
  } else {
    const styleEl = ctx.parentDoc.getElementById(STYLE_ID);
    if (styleEl) styleEl.remove();
  }
}

export async function requestBrowserFullscreen(): Promise<boolean> {
  try {
    const ctx = getParentContext();
    const target = ctx?.parentDoc.documentElement || document.documentElement;
    if (target.requestFullscreen) {
      await target.requestFullscreen();
      return true;
    }
    const webkitTarget = target as unknown as { webkitRequestFullscreen?: () => Promise<void> | void };
    if (webkitTarget.webkitRequestFullscreen) {
      await webkitTarget.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Ignore browser gesture or iOS Safari restriction
  }
  return false;
}

export function exitBrowserFullscreen(): void {
  try {
    const ctx = getParentContext();
    const docs = [ctx?.parentDoc, document].filter(Boolean) as Document[];
    for (const d of docs) {
      if (d.fullscreenElement && d.exitFullscreen) {
        d.exitFullscreen().catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

export function isInBrowserFullscreen(): boolean {
  try {
    const ctx = getParentContext();
    return Boolean(ctx?.parentDoc.fullscreenElement || document.fullscreenElement);
  } catch {
    return Boolean(document.fullscreenElement);
  }
}
