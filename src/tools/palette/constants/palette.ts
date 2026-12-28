/** The colors of the product in one kind of theme. */
interface Palette {
  /** Shades of the color of the product, the strongest first, with steps that are about equal to the eye. */
  readonly shades: readonly [string, string, string, string, string];
  /** For what is no shade, and must not be taken for one. */
  readonly apart: string;
}

/** The colors of the product by kind of theme. To give it another color, change the values here and nothing else. */
export const PALETTE = {
  light: {
    shades: ['#004a99', '#2f66ad', '#5882ba', '#809ec5', '#a8b9d0'],
    apart: '#8c6e23',
  },
  dark: {
    shades: ['#5ba0fa', '#5388ce', '#4a71a5', '#415a7d', '#374557'],
    apart: '#e5bf68',
  },
  highContrast: {
    shades: ['#aed0fe', '#7cb3fc', '#6d96cc', '#5f7a9e', '#505f72'],
    apart: '#ffd05c',
  },
  highContrastLight: {
    shades: ['#004085', '#1c549a', '#416aa0', '#637fa5', '#8394aa'],
    apart: '#6b5200',
  },
} as const satisfies Record<string, Palette>;
