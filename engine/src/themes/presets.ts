import type { ThemePresetId } from '../types/game';

export interface ThemeTokens {
  id: ThemePresetId;
  label: string;
  isDark: boolean;
  vars: Record<string, string>;
}

export const THEME_PRESETS: Record<ThemePresetId, ThemeTokens> = {
  'jp-sky-breeze': {
    id: 'jp-sky-breeze',
    label: '晴空清风（默认）',
    isDark: false,
    vars: {
      '--ctg-bg-base': '#eef6ff',
      '--ctg-bg-accent': '#fff8fb',
      '--ctg-surface': 'rgba(255, 255, 255, 0.91)',
      '--ctg-surface-strong': 'rgba(255, 255, 255, 0.97)',
      '--ctg-surface-soft': 'rgba(242, 248, 255, 0.88)',
      '--ctg-border': 'rgba(147, 197, 253, 0.78)',
      '--ctg-border-soft': 'rgba(191, 219, 254, 0.65)',
      '--ctg-text': '#273649',
      '--ctg-text-muted': '#64748b',
      '--ctg-accent': '#5ba4e6',
      '--ctg-accent-soft': '#eaf4ff',
      '--ctg-accent-text': '#2a6bb0',
      '--ctg-secondary': '#f49cb3',
      '--ctg-secondary-soft': '#fff1f5',
      '--ctg-shadow': '0 14px 36px rgba(68, 102, 146, 0.12)',
    },
  },
  'jp-sakura-milk': {
    id: 'jp-sakura-milk',
    label: '樱奶轻恋',
    isDark: false,
    vars: {
      '--ctg-bg-base': '#fff6f8',
      '--ctg-bg-accent': '#fffdf7',
      '--ctg-surface': 'rgba(255, 253, 252, 0.92)',
      '--ctg-surface-strong': 'rgba(255, 255, 255, 0.97)',
      '--ctg-surface-soft': 'rgba(255, 245, 248, 0.90)',
      '--ctg-border': 'rgba(244, 165, 184, 0.72)',
      '--ctg-border-soft': 'rgba(251, 207, 219, 0.7)',
      '--ctg-text': '#43343a',
      '--ctg-text-muted': '#7d6971',
      '--ctg-accent': '#ea8aa5',
      '--ctg-accent-soft': '#fff0f4',
      '--ctg-accent-text': '#b84c6c',
      '--ctg-secondary': '#88b9e6',
      '--ctg-secondary-soft': '#eef6ff',
      '--ctg-shadow': '0 14px 36px rgba(173, 104, 126, 0.12)',
    },
  },
  'jp-sunlit-campus': {
    id: 'jp-sunlit-campus',
    label: '薄荷日光',
    isDark: false,
    vars: {
      '--ctg-bg-base': '#f2fbf7',
      '--ctg-bg-accent': '#fffdf2',
      '--ctg-surface': 'rgba(252, 255, 253, 0.92)',
      '--ctg-surface-strong': 'rgba(255, 255, 255, 0.97)',
      '--ctg-surface-soft': 'rgba(240, 250, 246, 0.90)',
      '--ctg-border': 'rgba(124, 207, 184, 0.75)',
      '--ctg-border-soft': 'rgba(181, 232, 217, 0.7)',
      '--ctg-text': '#283d37',
      '--ctg-text-muted': '#5c756d',
      '--ctg-accent': '#54b89c',
      '--ctg-accent-soft': '#e9f9f3',
      '--ctg-accent-text': '#257d64',
      '--ctg-secondary': '#f0b86e',
      '--ctg-secondary-soft': '#fff8ea',
      '--ctg-shadow': '0 14px 36px rgba(59, 130, 110, 0.11)',
    },
  },
  'jp-parchment-light': {
    id: 'jp-parchment-light',
    label: '晨光物语',
    isDark: false,
    vars: {
      '--ctg-bg-base': '#fbf7ee',
      '--ctg-bg-accent': '#f3f7fa',
      '--ctg-surface': 'rgba(252, 249, 241, 0.93)',
      '--ctg-surface-strong': 'rgba(255, 253, 248, 0.98)',
      '--ctg-surface-soft': 'rgba(247, 241, 229, 0.90)',
      '--ctg-border': 'rgba(201, 169, 110, 0.72)',
      '--ctg-border-soft': 'rgba(224, 204, 164, 0.7)',
      '--ctg-text': '#3b3329',
      '--ctg-text-muted': '#766957',
      '--ctg-accent': '#c29a54',
      '--ctg-accent-soft': '#faf2e1',
      '--ctg-accent-text': '#8d6828',
      '--ctg-secondary': '#7aa2c4',
      '--ctg-secondary-soft': '#eef5fb',
      '--ctg-shadow': '0 14px 36px rgba(128, 102, 58, 0.12)',
    },
  },
  'jp-moonlit-calm': {
    id: 'jp-moonlit-calm',
    label: '月影清夜',
    isDark: true,
    vars: {
      '--ctg-bg-base': '#182232',
      '--ctg-bg-accent': '#233146',
      '--ctg-surface': 'rgba(30, 41, 59, 0.88)',
      '--ctg-surface-strong': 'rgba(25, 35, 51, 0.96)',
      '--ctg-surface-soft': 'rgba(38, 51, 71, 0.84)',
      '--ctg-border': 'rgba(186, 210, 236, 0.42)',
      '--ctg-border-soft': 'rgba(148, 163, 184, 0.28)',
      '--ctg-text': '#eef4fb',
      '--ctg-text-muted': '#a5b7cc',
      '--ctg-accent': '#8fbbe8',
      '--ctg-accent-soft': 'rgba(143, 187, 232, 0.16)',
      '--ctg-accent-text': '#c2ddf7',
      '--ctg-secondary': '#e0a7b8',
      '--ctg-secondary-soft': 'rgba(224, 167, 184, 0.16)',
      '--ctg-shadow': '0 16px 40px rgba(8, 15, 28, 0.35)',
    },
  },
};

export function applyThemePreset(presetId: ThemePresetId, overrides?: Partial<Record<string, string>>) {
  const preset = THEME_PRESETS[presetId] || THEME_PRESETS['jp-sky-breeze'];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(preset.vars)) {
    root.style.setProperty(k, v);
  }
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (v && k.startsWith('--ctg-')) {
        root.style.setProperty(k, v);
      }
    }
  }
}
