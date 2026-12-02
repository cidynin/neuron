import type { ColorPalette } from '../types/neuron';

export type FaviconPaletteColors = Pick<
  ColorPalette,
  'bg' | 'surface' | 'border' | 'star' | 'accent' | 'text'
> & {
  jewel?: string;
};

// Exact 11-point starburst geometry from NeuronStar.tsx (32x32 coordinate space)
const STAR_POINTS_32 =
  '16.00,1.80 17.63,10.43 23.68,4.05 20.38,12.20 28.92,10.10 21.74,15.17 30.06,18.02 21.28,18.41 26.73,25.30 19.14,20.88 20.00,29.62 16.00,21.80 12.00,29.62 12.86,20.88 5.27,25.30 10.72,18.41 1.94,18.02 10.26,15.17 3.08,10.10 11.62,12.20 8.32,4.05 14.37,10.43';

type Rgb = [number, number, number];

function parseColorToRgb(value: string | undefined): Rgb | null {
  if (!value) return null;
  const trimmed = value.trim();
  const hexMatch = trimmed.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hexMatch) {
    const raw = hexMatch[1];
    if (raw.length === 3) {
      return [
        parseInt(raw[0] + raw[0], 16),
        parseInt(raw[1] + raw[1], 16),
        parseInt(raw[2] + raw[2], 16),
      ];
    }
    return [
      parseInt(raw.slice(0, 2), 16),
      parseInt(raw.slice(2, 4), 16),
      parseInt(raw.slice(4, 6), 16),
    ];
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i,
  );
  if (rgbMatch) {
    const clamp = (n: number) => Math.max(0, Math.min(255, n));
    return [
      clamp(Number(rgbMatch[1])),
      clamp(Number(rgbMatch[2])),
      clamp(Number(rgbMatch[3])),
    ];
  }

  return null;
}

function rgbToHex([r, g, b]: Rgb): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function relativeLuminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

export function faviconContrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function resolveHex(value: string | undefined, fallbackHex: string): string {
  if (!value) return fallbackHex;
  const trimmed = value.trim();
  if (!trimmed || /[<>"'\\]/.test(trimmed)) return fallbackHex;
  const parsed = parseColorToRgb(trimmed);
  return parsed ? rgbToHex(parsed) : fallbackHex;
}

/**
 * Resolves palette-matched, crisp SVG favicon colors with guaranteed >= 4.5:1
 * contrast for the starburst at 16x16 browser tab scale while keeping each
 * palette's signature hue front and center.
 */
export function resolveFaviconColors(palette: FaviconPaletteColors): {
  bg: string;
  surface: string;
  accent: string;
  glow: string;
  star: string;
  starHighlight: string;
  rim: string;
} {
  const bg = resolveHex(palette.bg, '#000000');
  const surface = resolveHex(palette.surface, '#19191c');
  const text = resolveHex(palette.text, '#ffffff');
  const accent = resolveHex(palette.accent, text);
  const glow = resolveHex(palette.jewel, accent);
  const rawStar = resolveHex(palette.star, accent);
  const border = resolveHex(palette.border, surface);

  const bgRgb = parseColorToRgb(bg)!;
  const surfaceRgb = parseColorToRgb(surface)!;
  const baseMidRgb = mixRgb(bgRgb, surfaceRgb, 0.5);
  const textRgb = parseColorToRgb(text)!;
  const accentRgb = parseColorToRgb(accent)!;
  let starRgb = parseColorToRgb(rawStar)!;

  // Avoid invisible star when star matches bg, preferring accent then text.
  if (rawStar.toLowerCase() === bg.toLowerCase()) {
    starRgb = accent.toLowerCase() === bg.toLowerCase() ? textRgb : accentRgb;
  }

  // Ensure crisp >= 4.5:1 contrast against both `bg` and `bg/surface` midpoint.
  const minBaseContrast = (rgb: Rgb) =>
    Math.min(faviconContrastRatio(bgRgb, rgb), faviconContrastRatio(baseMidRgb, rgb));

  if (minBaseContrast(starRgb) < 4.5) {
    const blackTarget: Rgb = [0, 0, 0];
    const whiteTarget: Rgb = [255, 255, 255];
    const preferredInk: Rgb =
      faviconContrastRatio(bgRgb, blackTarget) >= faviconContrastRatio(bgRgb, whiteTarget)
        ? blackTarget
        : whiteTarget;
    const highContrastTarget: Rgb =
      minBaseContrast(textRgb) >= 4.5
        ? textRgb
        : minBaseContrast(preferredInk) >= 4.5
          ? preferredInk
          : faviconContrastRatio(bgRgb, textRgb) >= 4.55
            ? textRgb
            : preferredInk;

    let updated = false;
    for (let step = 0.05; step <= 1.001; step += 0.05) {
      const candidate = mixRgb(starRgb, highContrastTarget, Math.min(1, step));
      if (minBaseContrast(candidate) >= 4.55) {
        starRgb = candidate;
        updated = true;
        break;
      }
    }
    if (!updated) {
      for (let step = 0.05; step <= 1.001; step += 0.05) {
        const candidate = mixRgb(starRgb, highContrastTarget, Math.min(1, step));
        if (faviconContrastRatio(bgRgb, candidate) >= 4.55) {
          starRgb = candidate;
          updated = true;
          break;
        }
      }
    }
    if (!updated) {
      starRgb = highContrastTarget;
    }
  }

  const isLightBg = relativeLuminance(baseMidRgb) > 0.35;
  const starHighlightRgb = mixRgb(
    starRgb,
    isLightBg ? bgRgb : [255, 255, 255],
    isLightBg ? 0.05 : 0.14,
  );

  const borderRgb = parseColorToRgb(border)!;
  const rimRgb = mixRgb(borderRgb, accentRgb, 0.25);

  return {
    bg,
    surface,
    accent,
    glow,
    star: rgbToHex(starRgb),
    starHighlight: rgbToHex(starHighlightRgb),
    rim: rgbToHex(rimRgb),
  };
}

/**
 * Generates a crisp, palette-aware SVG favicon:
 * - Full-bleed pixel-aligned squircle (0..64) with zero harsh wireframe border
 * - Surface-to-bg depth + radial jewel/accent aura so dark palettes stay unmistakably tinted
 * - Optically centered 11-point Neuron starburst sized cleanly for 16x16 tab rendering
 */
export function buildNeuronFaviconSvg(palette: FaviconPaletteColors): string {
  const { bg, surface, accent, glow, star, starHighlight } =
    resolveFaviconColors(palette);

  // Full 0..64 squircle aligns cleanly on 16x16 / 32x32 pixel grids (no subpixel edge halo).
  // Star scaled 1.48x (32 * 1.48 = 47.36) optically centered at (8.32, 8.76).
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">`,
    `<defs>`,
    `<linearGradient id="nbg" x1="0.1" y1="0" x2="0.9" y2="1">`,
    `<stop offset="0%" stop-color="${surface}"/>`,
    `<stop offset="100%" stop-color="${bg}"/>`,
    `</linearGradient>`,
    `<linearGradient id="ntint" x1="0" y1="0" x2="1" y2="1">`,
    `<stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>`,
    `<stop offset="55%" stop-color="${accent}" stop-opacity="0.08"/>`,
    `<stop offset="100%" stop-color="${accent}" stop-opacity="0"/>`,
    `</linearGradient>`,
    `<radialGradient id="nglow" cx="0.5" cy="0.48" r="0.52">`,
    `<stop offset="0%" stop-color="${glow}" stop-opacity="0.46"/>`,
    `<stop offset="55%" stop-color="${glow}" stop-opacity="0.14"/>`,
    `<stop offset="100%" stop-color="${glow}" stop-opacity="0"/>`,
    `</radialGradient>`,
    `<linearGradient id="nstar" x1="0.2" y1="0" x2="0.8" y2="1">`,
    `<stop offset="0%" stop-color="${starHighlight}"/>`,
    `<stop offset="100%" stop-color="${star}"/>`,
    `</linearGradient>`,
    `</defs>`,
    `<rect x="0" y="0" width="64" height="64" rx="18" fill="${bg}"/>`,
    `<rect x="0" y="0" width="64" height="64" rx="18" fill="url(#nbg)"/>`,
    `<rect x="0" y="0" width="64" height="64" rx="18" fill="url(#ntint)"/>`,
    `<rect x="0" y="0" width="64" height="64" rx="18" fill="url(#nglow)"/>`,
    `<g transform="translate(8.32 8.76) scale(1.48)">`,
    `<polygon points="${STAR_POINTS_32}" fill="url(#nstar)"/>`,
    `</g>`,
    `</svg>`,
  ].join('');
}

export function buildNeuronFaviconDataUrl(palette: FaviconPaletteColors): string {
  const svg = buildNeuronFaviconSvg(palette);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function applyPaletteFavicon(palette: FaviconPaletteColors): void {
  if (typeof document === 'undefined') return;
  const href = buildNeuronFaviconDataUrl(palette);
  const existingLinks = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'),
  );
  const primary = existingLinks[0];
  if (
    existingLinks.length !== 1 ||
    primary?.getAttribute('href') !== href ||
    primary?.type !== 'image/svg+xml'
  ) {
    for (const oldLink of existingLinks) {
      oldLink.remove();
    }
    const freshLink = document.createElement('link');
    freshLink.rel = 'icon';
    freshLink.type = 'image/svg+xml';
    freshLink.setAttribute('href', href);
    document.head.appendChild(freshLink);
  }

  let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.name = 'theme-color';
    document.head.appendChild(themeMeta);
  }
  const bg = resolveHex(palette.bg, '#000000');
  if (themeMeta.content !== bg) {
    themeMeta.content = bg;
  }
}
