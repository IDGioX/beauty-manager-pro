// Atmosfere del centro. Ognuna ha due colori, come gli sfondi di Apple:
// - light/dark: l'accento delle azioni, della selezione e dello stato in corso;
// - aura: il compagno luminoso che, con l'accento, colora il fondo della finestra e traspare dal vetro.
// I grigi in index.css prendono una punta dell'accento (come "tinta dello sfondo nelle finestre" di macOS).
// Accenti ricavati dalle palette originali tenendo la tinta (OKLCH) e regolando la luce:
// "light" regge testo bianco a 4,6:1; "dark" bilancia bianco sopra e contrasto sulla card scura (~4,1:1).

export interface ColorPalette {
  id: string;
  name: string;
  light: string;
  dark: string;
  aura: string;
}

export const COLOR_PALETTES: ColorPalette[] = [
  { id: 'coral-beauty', name: 'Corallo', light: '#AF5F4B', dark: '#BB6550', aura: '#F2A65A' },
  { id: 'cherry-sakura', name: 'Ciliegio', light: '#B45678', dark: '#C05C80', aura: '#C39BEA' },
  { id: 'berry-luxe', name: 'Mora', light: '#AB5C7D', dark: '#B76285', aura: '#8C82F0' },
  { id: 'lavender-spa', name: 'Lavanda', light: '#8967A6', dark: '#926EB1', aura: '#EE9CC6' },
  { id: 'midnight-glam', name: 'Notte', light: '#6072B1', dark: '#677ABD', aura: '#5EC2E6' },
  { id: 'ocean-calm', name: 'Oceano', light: '#00818E', dark: '#008A97', aura: '#5B9CF2' },
  { id: 'mint-fresh', name: 'Menta', light: '#00837C', dark: '#008C84', aura: '#A8DC7A' },
  { id: 'forest-wellness', name: 'Bosco', light: '#258464', dark: '#288D6B', aura: '#D6C064' },
  { id: 'golden-hour', name: 'Ambra', light: '#9E6A2F', dark: '#A87132', aura: '#EE8F86' },
  { id: 'rose-gold', name: 'Rame', light: '#A5663B', dark: '#B06D40', aura: '#D9788F' },
  { id: 'peach-blossom', name: 'Pesca', light: '#AD6049', dark: '#B8674E', aura: '#F6CF7E' },
  { id: 'modern-gray', name: 'Ardesia', light: '#5D7987', dark: '#64818F', aura: '#9FB3EA' },
];

export const getPaletteById = (id: string): ColorPalette =>
  COLOR_PALETTES.find((p) => p.id === id) ?? COLOR_PALETTES[0];

export const getDefaultPalette = (): ColorPalette => COLOR_PALETTES[0];
