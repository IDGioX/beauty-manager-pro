// Accenti del centro. Fondi, testi e superfici sono neutri e stanno in index.css:
// la palette sceglie solo il colore delle azioni, della selezione e dello stato in corso.
// Valori ricavati dalle palette originali tenendo la tinta (OKLCH) e regolando la luce:
// "light" regge testo bianco a 4,6:1; "dark" bilancia bianco sopra e contrasto sulla card scura (~4,1:1).

export interface ColorPalette {
  id: string;
  name: string;
  light: string;
  dark: string;
}

export const COLOR_PALETTES: ColorPalette[] = [
  { id: 'coral-beauty', name: 'Corallo', light: '#AF5F4B', dark: '#BB6550' },
  { id: 'cherry-sakura', name: 'Ciliegio', light: '#B45678', dark: '#C05C80' },
  { id: 'berry-luxe', name: 'Mora', light: '#AB5C7D', dark: '#B76285' },
  { id: 'lavender-spa', name: 'Lavanda', light: '#8967A6', dark: '#926EB1' },
  { id: 'midnight-glam', name: 'Notte', light: '#6072B1', dark: '#677ABD' },
  { id: 'ocean-calm', name: 'Oceano', light: '#00818E', dark: '#008A97' },
  { id: 'mint-fresh', name: 'Menta', light: '#00837C', dark: '#008C84' },
  { id: 'forest-wellness', name: 'Bosco', light: '#258464', dark: '#288D6B' },
  { id: 'golden-hour', name: 'Ambra', light: '#9E6A2F', dark: '#A87132' },
  { id: 'rose-gold', name: 'Rame', light: '#A5663B', dark: '#B06D40' },
  { id: 'peach-blossom', name: 'Pesca', light: '#AD6049', dark: '#B8674E' },
  { id: 'modern-gray', name: 'Ardesia', light: '#5D7987', dark: '#64818F' },
];

export const getPaletteById = (id: string): ColorPalette =>
  COLOR_PALETTES.find((p) => p.id === id) ?? COLOR_PALETTES[0];

export const getDefaultPalette = (): ColorPalette => COLOR_PALETTES[0];
