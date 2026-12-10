import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserSettings } from '../types/user';
import { COLOR_PALETTES, ColorPalette, getDefaultPalette, getPaletteById } from '../config/colorPalettes';

export interface ThemeConfig {
  mode: 'light' | 'dark' | 'auto';
  paletteId: string;
  fontSize: 'xs' | 'sm' | 'base' | 'lg' | 'xl';
  customLogo?: string;
  // Trasparenza del vetro, come il regolatore di iOS 27: 0 = opaco, 1 = massima trasparenza
  glassClarity: number;
}

interface ThemeState {
  config: ThemeConfig;
  appliedMode: 'light' | 'dark';
  currentPalette: ColorPalette;

  setTheme: (config: Partial<ThemeConfig>) => void;
  setPalette: (paletteId: string) => void;
  applyTheme: () => void;
  initTheme: () => void;
  initFromUserSettings: (settings: UserSettings) => void;
  resetToDefault: () => void;
  getAvailablePalettes: () => ColorPalette[];
}

const DEFAULT_CONFIG: ThemeConfig = {
  mode: 'light',
  paletteId: 'coral-beauty',
  fontSize: 'base',
  glassClarity: 0.5,
};

const FONT_SIZE_MAP = {
  xs: '13px',
  sm: '14px',
  base: '15px',
  lg: '16px',
  xl: '17px',
};

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

// Fondi, testi e vetro vivono in index.css (:root e .dark): qui si applicano solo le scelte dell'utente
function applyToDocument(config: ThemeConfig, palette: ColorPalette): 'light' | 'dark' {
  const root = document.documentElement;
  const mode = config.mode === 'auto' ? (darkQuery().matches ? 'dark' : 'light') : config.mode;

  root.classList.toggle('dark', mode === 'dark');
  root.style.setProperty('--color-primary', mode === 'dark' ? palette.dark : palette.light);
  root.style.setProperty('--color-aura', palette.aura);
  root.style.setProperty('--font-size-base', FONT_SIZE_MAP[config.fontSize] ?? FONT_SIZE_MAP.base);

  const clarity = Math.min(1, Math.max(0, config.glassClarity ?? DEFAULT_CONFIG.glassClarity));
  root.style.setProperty('--glass-clarity', String(clarity));
  // A zero il vetro è opaco: senza sfocatura si risparmia lavoro alla scheda grafica
  root.dataset.glass = clarity === 0 ? 'off' : 'on';

  return mode;
}

let systemListenerAttached = false;

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      config: DEFAULT_CONFIG,
      appliedMode: 'light',
      currentPalette: getDefaultPalette(),

      setTheme: (newConfig) => {
        const config = { ...get().config, ...newConfig };
        set({ config, currentPalette: getPaletteById(config.paletteId) });
        get().applyTheme();
      },

      setPalette: (paletteId) => get().setTheme({ paletteId }),

      applyTheme: () => {
        const { config, currentPalette } = get();
        set({ appliedMode: applyToDocument(config, currentPalette) });
      },

      initTheme: () => {
        set({ currentPalette: getPaletteById(get().config.paletteId) });
        if (!systemListenerAttached) {
          systemListenerAttached = true;
          darkQuery().addEventListener('change', () => {
            if (get().config.mode === 'auto') get().applyTheme();
          });
        }
        get().applyTheme();
      },

      initFromUserSettings: (settings: UserSettings) => {
        const paletteId = settings.palette_id || DEFAULT_CONFIG.paletteId;
        set({
          config: {
            ...get().config, // il vetro è una preferenza del dispositivo, non dell'utente
            mode: settings.theme_mode,
            paletteId,
            fontSize: settings.font_size,
            customLogo: settings.custom_logo_url || undefined,
          },
          currentPalette: getPaletteById(paletteId),
        });
        get().applyTheme();
      },

      resetToDefault: () => {
        set({ config: DEFAULT_CONFIG, currentPalette: getDefaultPalette() });
        get().applyTheme();
      },

      getAvailablePalettes: () => COLOR_PALETTES,
    }),
    {
      name: 'theme-storage',
      partialize: (state) => ({ config: state.config }),
      merge: (persisted, current) => ({
        ...current,
        config: { ...DEFAULT_CONFIG, ...(persisted as Partial<ThemeState>)?.config },
      }),
      onRehydrateStorage: () => (state) => {
        // Applica subito, prima del primo disegno, per evitare il lampo di tema sbagliato
        if (state) {
          state.currentPalette = getPaletteById(state.config.paletteId);
          state.appliedMode = applyToDocument(state.config, state.currentPalette);
        }
      },
    }
  )
);
