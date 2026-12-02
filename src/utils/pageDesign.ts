import type { ColorPalette, PageDesignPattern, PageDesignSize } from '../types/neuron';

export interface PageDesignOption {
  id: PageDesignPattern;
  label: string;
}

export interface PageDesignSizeOption {
  id: PageDesignSize;
  label: string;
  crossCellPx: number;
  polkaSpacingPx: number;
  polkaDotRadiusPx: number;
  checkeredCellPx: number;
  grainTilePx: number;
  grainBaseFreq: number;
  terrazzoTilePx: number;
  honeycombWidthPx: number;
  honeycombHeightPx: number;
  topographicTilePx: number;
}

export type PageDesignPaletteColors = Partial<
  Pick<ColorPalette, 'bg' | 'surface' | 'text' | 'muted' | 'accent' | 'border'>
>;

export const PAGE_DESIGN_OPTIONS: PageDesignOption[] = [
  { id: 'none', label: 'off' },
  { id: 'cross', label: 'cross' },
  { id: 'polka', label: 'polka' },
  { id: 'checkered', label: 'checkered' },
  { id: 'grain', label: 'grain' },
  { id: 'terrazzo', label: 'terrazzo' },
  { id: 'honeycomb', label: 'honeycomb' },
  { id: 'topographic', label: 'topographic' },
];

export const PAGE_DESIGN_SIZE_OPTIONS: PageDesignSizeOption[] = [
  {
    id: 'small',
    label: 'small',
    crossCellPx: 18,
    polkaSpacingPx: 22,
    polkaDotRadiusPx: 1.35,
    checkeredCellPx: 18,
    grainTilePx: 150,
    grainBaseFreq: 0.85,
    terrazzoTilePx: 135,
    honeycombWidthPx: 36,
    honeycombHeightPx: 20.78,
    topographicTilePx: 165,
  },
  {
    id: 'medium',
    label: 'medium',
    crossCellPx: 28,
    polkaSpacingPx: 34,
    polkaDotRadiusPx: 2.1,
    checkeredCellPx: 28,
    grainTilePx: 210,
    grainBaseFreq: 0.56,
    terrazzoTilePx: 195,
    honeycombWidthPx: 54,
    honeycombHeightPx: 31.18,
    topographicTilePx: 235,
  },
  {
    id: 'large',
    label: 'large',
    crossCellPx: 42,
    polkaSpacingPx: 50,
    polkaDotRadiusPx: 3.0,
    checkeredCellPx: 42,
    grainTilePx: 290,
    grainBaseFreq: 0.36,
    terrazzoTilePx: 275,
    honeycombWidthPx: 81,
    honeycombHeightPx: 46.77,
    topographicTilePx: 330,
  },
];

export function isValidPageDesign(value: unknown): value is PageDesignPattern {
  return (
    value === 'none' ||
    value === 'cross' ||
    value === 'polka' ||
    value === 'checkered' ||
    value === 'grain' ||
    value === 'terrazzo' ||
    value === 'honeycomb' ||
    value === 'topographic'
  );
}

export function isValidPageDesignSize(value: unknown): value is PageDesignSize {
  return value === 'small' || value === 'medium' || value === 'large';
}

export function getPageDesignSizeMeta(size: PageDesignSize): PageDesignSizeOption {
  return (
    PAGE_DESIGN_SIZE_OPTIONS.find((opt) => opt.id === size) ??
    PAGE_DESIGN_SIZE_OPTIONS[1]
  );
}

export interface PageDesignCss {
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
}

type Rgb = [number, number, number];

function parseColorRgb(raw: string | undefined, fallback: Rgb): Rgb {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const hex = trimmed.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) {
      return [
        parseInt(h[0] + h[0], 16),
        parseInt(h[1] + h[1], 16),
        parseInt(h[2] + h[2], 16),
      ];
    }
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  const rgb = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i,
  );
  if (rgb) {
    const clamp = (n: number) => Math.max(0, Math.min(255, n));
    return [
      clamp(Number(rgb[1])),
      clamp(Number(rgb[2])),
      clamp(Number(rgb[3])),
    ];
  }
  return fallback;
}

function rgbToHex([r, g, b]: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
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

function svgDataUrl(svg: string): string {
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

// 22 seamless toroidal-wrapped terrazzo stone chips on a 200x200 tile
const TERRAZZO_CHIPS: ReadonlyArray<{ kind: 0 | 1 | 2; poly: string }> = [
  { kind: 2, poly: '174.0,193.7 164.1,187.7 170.8,183.0 178.7,186.5' },
  { kind: 0, poly: '107.8,72.5 113.3,60.9 119.6,52.1 128.1,61.0 130.5,73.9 119.7,76.3' },
  { kind: 1, poly: '80.7,95.5 84.2,89.9 95.0,89.9 97.3,97.3 90.3,102.8 83.0,106.7' },
  { kind: 0, poly: '140.1,-11.6 145.0,-7.0 142.2,-0.7 133.5,-2.1 130.8,-11.4' },
  { kind: 0, poly: '140.1,188.4 145.0,193.0 142.2,199.3 133.5,197.9 130.8,188.6' },
  { kind: 1, poly: '65.1,175.5 54.0,170.9 54.5,154.2 64.5,157.9 75.1,164.9' },
  { kind: 1, poly: '20.6,155.5 21.2,148.3 27.2,148.7 34.4,150.6 30.5,156.0 27.3,159.5' },
  { kind: 0, poly: '20.6,19.9 11.7,25.7 5.5,17.1 9.4,10.6 21.6,10.3' },
  { kind: 0, poly: '220.6,19.9 211.7,25.7 205.5,17.1 209.4,10.6 221.6,10.3' },
  { kind: 0, poly: '18.9,68.7 29.9,71.2 33.3,80.7 25.7,83.9 16.2,84.2 14.0,76.9' },
  { kind: 2, poly: '142.7,148.2 150.7,142.3 153.9,149.9 147.6,155.6' },
  { kind: 0, poly: '61.5,17.5 70.1,13.4 71.6,20.1 68.6,24.6 61.2,25.6' },
  { kind: 1, poly: '90.4,2.8 88.4,-7.2 92.3,-13.9 103.3,-8.4 100.1,-0.2' },
  { kind: 1, poly: '90.4,202.8 88.4,192.8 92.3,186.1 103.3,191.6 100.1,199.8' },
  { kind: 1, poly: '145.9,117.8 144.7,108.5 151.7,102.5 160.9,108.5 154.9,117.7' },
  { kind: 0, poly: '27.7,179.9 21.1,189.3 12.5,182.2 20.1,174.1' },
  { kind: 2, poly: '117.5,138.8 113.3,130.6 121.2,129.4' },
  { kind: 0, poly: '184.9,61.3 192.2,74.5 182.7,81.2 171.9,75.3 175.4,65.2' },
  { kind: 1, poly: '37.7,105.4 34.1,114.9 25.9,115.4 29.3,105.9' },
  { kind: 2, poly: '58.7,92.8 47.0,97.6 51.8,87.9' },
  { kind: 1, poly: '128.1,26.5 122.9,29.5 116.9,31.7 116.9,25.8 116.4,20.9 123.6,20.8' },
  { kind: 0, poly: '63.3,41.5 72.9,42.5 73.3,50.8 64.0,50.4' },
  { kind: 2, poly: '118.8,160.2 123.5,164.2 119.1,168.6 116.0,165.4' },
  { kind: 2, poly: '177.8,125.7 174.9,118.9 183.5,120.5' },
  { kind: 0, poly: '179.9,14.3 182.7,17.9 181.6,22.8 175.5,22.0 171.6,17.6 175.9,11.6' },
];

// Periodic Marching-Squares contour curves over [0..200]x[0..200] (zero tile seams)
const TOPO_BASE_PATHS: ReadonlyArray<string> = [
  'M103.4 0.0Q99.3 8.3 97.8 14.6Q96.3 20.8 98.0 27.1Q99.7 33.3 102.0 35.5Q104.2 37.6 108.3 40.8Q112.5 43.9 116.2 47.0Q119.8 50.0 122.4 52.4Q125.0 54.9 128.9 58.7Q132.8 62.5 135.3 64.6Q137.8 66.7 141.8 68.9Q145.8 71.1 150.0 69.8Q154.2 68.5 155.5 63.4Q156.8 58.3 157.4 52.1Q158.0 45.8 157.9 39.6Q157.8 33.3 156.3 27.1Q154.9 20.8 152.6 16.7Q150.3 12.5 148.0 9.8Q145.8 7.0 142.3 3.5L138.8 0.0M49.1 58.3Q57.5 58.3 55.8 63.2Q54.2 68.1 49.5 67.4Q44.9 66.7 47.0 62.5L49.1 58.3ZM169.8 95.8Q179.2 93.7 183.5 94.8Q187.8 95.8 191.8 98.7Q195.8 101.6 197.3 107.0Q198.7 112.5 197.6 118.8Q196.4 125.0 194.0 128.3Q191.7 131.7 186.5 130.4Q181.4 129.2 178.2 126.0Q175.0 122.8 172.9 119.1Q170.8 115.3 169.5 109.7Q168.1 104.2 169.0 100.0L169.8 95.8ZM0.0 153.1Q8.3 149.7 12.8 149.8Q17.2 150.0 23.2 150.5Q29.2 151.0 35.4 151.0Q41.7 151.1 45.8 148.9Q50.0 146.7 52.1 143.6Q54.2 140.5 56.4 136.9Q58.6 133.3 61.8 129.2Q65.0 125.0 67.9 122.7Q70.8 120.3 77.1 120.4Q83.3 120.5 85.4 122.9Q87.5 125.3 88.0 131.4Q88.5 137.5 86.3 141.7Q84.1 145.8 81.2 147.9Q78.4 150.0 72.5 151.6Q66.7 153.2 62.5 153.7Q58.3 154.3 53.4 156.3Q48.5 158.3 45.6 162.5Q42.6 166.7 40.1 170.8Q37.5 175.0 35.4 178.0Q33.3 181.0 30.6 184.3Q27.9 187.5 24.3 190.3Q20.8 193.1 16.7 194.6Q12.5 196.2 8.3 195.9Q4.2 195.6 2.1 194.5L0.0 193.4M200.0 193.4Q195.5 187.5 194.7 181.3Q193.9 175.0 194.8 168.8Q195.8 162.5 197.5 158.3Q199.3 154.2 199.6 153.6L200.0 153.1M103.4 200.0Q108.3 194.1 112.5 192.3Q116.7 190.5 121.0 191.1Q125.3 191.7 129.4 193.8Q133.5 195.8 136.1 197.9L138.8 200.0',
  'M0.0 3.2Q12.5 3.4 17.3 1.7L22.0 0.0M95.6 0.0Q91.7 9.7 89.6 15.2Q87.5 20.8 86.0 25.0Q84.4 29.2 82.5 33.3Q80.6 37.5 75.7 38.7Q70.8 39.9 64.6 40.4Q58.3 41.0 54.2 42.4Q50.0 43.9 45.8 46.8Q41.7 49.7 39.6 52.1Q37.5 54.5 35.1 58.5Q32.7 62.5 30.9 66.8Q29.2 71.1 29.2 76.7Q29.2 82.3 33.3 84.6Q37.5 86.8 41.7 87.3Q45.8 87.8 50.0 87.2Q54.2 86.6 58.3 83.6Q62.5 80.6 64.6 77.4Q66.7 74.3 68.8 70.0Q70.8 65.8 72.9 60.8Q75.0 55.8 77.1 50.9Q79.2 46.0 83.3 44.2Q87.5 42.4 93.1 44.1Q98.7 45.8 102.8 47.9Q107.0 50.0 109.9 52.1Q112.9 54.2 116.9 58.0Q120.8 61.9 122.9 64.3Q125.0 66.7 128.6 70.9Q132.2 75.0 134.9 77.6Q137.5 80.3 141.5 83.9Q145.5 87.5 147.7 89.9Q150.0 92.4 152.4 96.2Q154.8 100.0 156.7 104.2Q158.5 108.3 160.5 113.0Q162.5 117.7 164.6 121.8Q166.7 125.9 169.1 129.6Q171.5 133.3 174.7 137.5Q178.0 141.7 180.7 145.8Q183.3 149.9 184.5 154.1Q185.7 158.3 185.9 164.6Q186.0 170.8 185.9 177.1Q185.7 183.3 186.6 188.4Q187.5 193.4 190.0 196.7L192.5 200.0M149.6 0.0Q154.2 4.3 157.5 8.4Q160.8 12.5 162.4 16.7Q164.0 20.8 164.6 27.1Q165.1 33.3 165.1 39.6Q165.1 45.8 165.3 52.1Q165.5 58.3 166.2 62.5Q167.0 66.7 168.9 70.8Q170.9 75.0 175.0 78.3Q179.2 81.6 183.3 83.3Q187.5 85.0 191.7 86.3Q195.8 87.6 197.9 88.3L200.0 89.0M0.0 89.0Q8.3 93.6 9.6 98.9Q10.9 104.2 10.2 110.4Q9.5 116.7 9.7 122.9Q9.9 129.2 13.0 133.3Q16.0 137.5 20.5 138.9Q25.0 140.3 31.3 139.5Q37.5 138.7 41.6 136.0Q45.7 133.3 47.8 130.9Q50.0 128.5 52.8 124.7Q55.7 120.8 58.9 116.7Q62.1 112.5 64.6 110.4Q67.1 108.3 73.1 107.5Q79.2 106.7 83.3 108.3Q87.5 110.0 90.8 113.3Q94.1 116.7 95.6 120.8Q97.2 125.0 97.2 131.3Q97.3 137.5 96.2 141.7Q95.2 145.8 92.6 150.0Q90.0 154.2 86.7 156.3Q83.3 158.5 77.1 160.2Q70.8 161.8 66.7 163.0Q62.5 164.1 58.3 166.2Q54.2 168.2 50.4 171.6Q46.5 175.0 44.1 177.8Q41.7 180.6 38.9 184.1Q36.1 187.5 32.6 191.2Q29.2 194.9 25.6 197.4L22.0 200.0M95.6 200.0Q99.8 191.7 102.0 188.8Q104.2 186.0 108.3 183.9Q112.5 181.9 118.4 182.6Q124.4 183.3 128.9 185.4Q133.3 187.4 136.5 189.6Q139.6 191.7 142.7 194.2Q145.8 196.7 147.7 198.3L149.6 200.0',
  'M0.0 10.9Q12.5 10.1 16.7 9.0Q20.8 7.8 25.0 5.4Q29.2 2.9 30.8 1.5L32.4 0.0M0.0 79.2Q12.5 76.3 15.4 73.6Q18.3 70.8 21.2 66.7Q24.1 62.5 26.6 58.4Q29.2 54.4 31.3 51.4Q33.3 48.4 36.4 45.0Q39.5 41.7 42.7 39.3Q45.8 37.0 50.0 35.2Q54.2 33.3 60.3 31.3Q66.4 29.2 70.1 27.1Q73.7 25.0 76.4 22.2Q79.2 19.3 81.3 15.9Q83.3 12.4 85.4 7.7Q87.5 3.0 88.1 1.5L88.6 0.0M200.0 79.2Q187.5 76.4 183.3 73.6Q179.2 70.8 177.1 67.8Q175.0 64.8 173.5 59.5Q172.0 54.2 171.7 47.9Q171.5 41.7 172.0 35.4Q172.6 29.2 173.8 23.3Q175.0 17.4 177.1 14.1Q179.2 10.9 185.4 10.7Q191.7 10.4 195.8 10.6L200.0 10.9M89.5 58.3Q100.0 57.1 104.2 59.2Q108.3 61.3 111.2 64.0Q114.0 66.7 117.4 70.8Q120.7 75.0 122.8 77.9Q125.0 80.8 128.0 84.1Q131.0 87.5 134.3 90.6Q137.5 93.7 140.5 96.8Q143.6 100.0 146.6 104.2Q149.6 108.3 151.9 112.5Q154.2 116.6 156.3 120.7Q158.3 124.9 160.4 128.8Q162.5 132.7 164.6 136.2Q166.7 139.7 168.8 143.1Q170.8 146.5 172.9 150.5Q175.0 154.5 176.4 160.6Q177.7 166.7 177.5 172.9Q177.3 179.2 176.1 185.4Q175.0 191.6 172.9 195.0Q170.8 198.4 165.1 197.1Q159.4 195.8 155.9 193.8Q152.4 191.7 149.1 189.5Q145.8 187.3 141.7 184.6Q137.5 181.9 133.3 179.6Q129.2 177.4 125.0 175.7Q120.8 173.9 115.6 172.4Q110.4 170.8 105.9 168.8Q101.4 166.7 101.8 160.4Q102.2 154.2 103.1 147.9Q104.1 141.7 104.4 137.5Q104.8 133.3 104.6 127.1Q104.4 120.8 103.3 116.7Q102.2 112.5 99.2 108.3Q96.3 104.2 93.6 102.1Q90.8 100.0 87.1 97.6Q83.3 95.2 80.0 91.4Q76.6 87.5 77.3 81.3Q77.9 75.0 79.8 70.8Q81.7 66.7 84.6 63.1Q87.5 59.5 88.5 58.9L89.5 58.3ZM28.6 104.2Q37.5 102.3 41.7 104.5Q45.8 106.8 45.8 110.5Q45.8 114.2 43.8 118.0Q41.7 121.8 37.5 124.6Q33.3 127.4 28.6 126.2Q23.9 125.0 23.2 118.8Q22.5 112.5 25.5 108.3L28.6 104.2ZM32.4 200.0Q37.5 194.6 40.5 191.1Q43.5 187.5 46.8 184.0Q50.0 180.5 53.5 177.7Q57.0 175.0 61.7 172.9Q66.3 170.8 70.7 170.0Q75.0 169.2 81.3 169.3Q87.5 169.3 91.5 172.1Q95.5 175.0 94.1 181.3Q92.8 187.5 91.4 191.7Q90.1 195.8 89.4 197.9L88.6 200.0',
  'M41.6 0.0Q34.7 8.3 31.9 10.6Q29.2 12.8 23.5 14.8Q17.9 16.7 13.1 17.2Q8.3 17.8 4.2 18.2L0.0 18.6M81.0 0.0Q77.2 8.3 74.0 12.3Q70.8 16.3 67.3 18.6Q63.8 20.8 59.0 22.6Q54.2 24.4 50.0 25.8Q45.8 27.1 41.7 29.5Q37.5 31.8 34.9 34.7Q32.3 37.5 29.4 41.7Q26.6 45.8 24.0 50.0Q21.3 54.2 19.0 57.4Q16.7 60.6 13.4 63.6Q10.2 66.7 5.1 68.5L0.0 70.4M200.0 70.4Q187.5 67.1 185.1 64.8Q182.8 62.5 180.9 58.3Q179.0 54.2 178.6 47.9Q178.3 41.7 179.1 37.5Q179.9 33.3 182.1 29.2Q184.3 25.0 188.0 22.6Q191.7 20.2 195.8 19.4L200.0 18.6M95.8 75.0Q102.1 75.0 105.2 78.8Q108.3 82.7 108.3 86.5Q108.3 90.3 102.1 87.1Q95.8 83.8 95.8 79.4L95.8 75.0ZM113.9 100.0Q125.0 99.6 129.0 101.9Q133.0 104.2 135.6 106.3Q138.2 108.3 141.7 112.5Q145.3 116.7 147.6 120.5Q150.0 124.3 152.1 128.3Q154.2 132.3 156.3 136.4Q158.3 140.5 160.4 144.7Q162.5 148.9 164.4 153.6Q166.3 158.3 167.0 162.5Q167.7 166.7 167.0 170.8Q166.4 175.0 162.4 178.1Q158.3 181.1 154.2 180.1Q150.0 179.0 145.8 177.0Q141.7 174.9 137.5 172.8Q133.3 170.6 129.2 168.4Q125.0 166.2 120.8 163.1Q116.7 159.9 114.6 155.5Q112.5 151.1 112.2 146.4Q111.8 141.7 112.1 135.4Q112.5 129.2 112.7 125.0Q113.0 120.8 113.3 114.6Q113.6 108.3 113.8 104.2L113.9 100.0ZM41.6 200.0Q45.8 194.7 49.1 191.1Q52.3 187.5 55.3 185.1Q58.3 182.7 62.5 180.9Q66.7 179.1 71.1 179.1Q75.6 179.2 79.2 183.3Q82.7 187.5 81.9 193.8L81.0 200.0',
];

const TOPO_SUMMIT_PATHS: ReadonlyArray<string> = [
  'M111.6 4.2Q120.8 0.3 125.8 2.2Q130.7 4.2 134.1 7.2Q137.5 10.2 140.0 13.5Q142.4 16.7 144.5 20.8Q146.6 25.0 147.6 31.3Q148.6 37.5 147.2 43.1Q145.8 48.6 141.7 49.7Q137.5 50.8 133.3 48.3Q129.2 45.8 126.5 43.8Q123.8 41.7 120.2 38.8Q116.7 35.9 113.3 32.5Q109.9 29.2 108.1 25.0Q106.3 20.8 107.3 14.7Q108.3 8.7 110.0 6.4L111.6 4.2ZM7.9 166.7Q16.7 162.5 21.7 164.6Q26.7 166.7 25.8 172.0Q25.0 177.3 22.2 180.3Q19.4 183.3 13.8 184.0Q8.3 184.6 6.4 179.8Q4.4 175.0 6.1 170.8L7.9 166.7Z',
  'M52.8 0.0Q49.7 8.3 54.0 10.1Q58.3 11.9 62.5 9.4Q66.7 7.0 68.8 3.5L71.0 0.0M0.0 26.9Q12.5 26.3 16.7 28.3Q20.8 30.3 20.8 34.4Q20.8 38.6 18.8 43.3Q16.7 48.0 14.5 51.1Q12.4 54.2 8.3 57.3Q4.2 60.4 2.1 61.0L0.0 61.5M200.0 61.5Q190.6 58.3 188.3 54.2Q186.1 50.0 186.5 43.8Q187.0 37.5 189.4 34.2Q191.7 30.9 195.8 28.9L200.0 26.9M126.5 120.8Q134.7 120.8 138.2 124.0Q141.7 127.2 143.8 130.6Q145.8 133.9 147.9 138.6Q150.0 143.3 151.4 148.7Q152.8 154.2 151.4 158.5Q150.0 162.9 145.0 162.7Q140.1 162.5 135.5 160.4Q131.0 158.3 128.0 155.7Q125.0 153.1 122.9 147.9Q120.8 142.7 120.8 138.5Q120.8 134.2 122.1 129.6Q123.4 125.0 124.9 122.9L126.5 120.8ZM52.8 200.0Q58.3 193.8 62.5 192.3Q66.7 190.7 69.0 193.3Q71.4 195.8 71.2 197.9L71.0 200.0',
];

/**
 * Computes deterministic CSS background properties for note page designs:
 * - `cross`: strict 1:1 uniform square grid lines matching graph paper
 * - `polka`: clean staggered polka dots in 3 proportional scales
 * - `checkered`: alternating 1:1 checkerboard squares in 3 proportional scales
 * - `grain`: subtle seamless tactile analog film/paper grain
 * - `terrazzo`: editorial seamlessly tiled crushed-stone flecks in 3 palette tones
 * - `honeycomb`: exact proportional hexagonal grid
 * - `topographic`: seamless elevation contour map with gentle accent summits
 */
export function getPageDesignStyle(
  pattern: PageDesignPattern,
  size: PageDesignSize,
  palette?: PageDesignPaletteColors,
): PageDesignCss {
  if (pattern === 'none') return {};

  const meta = getPageDesignSizeMeta(size);

  if (pattern === 'cross') {
    const cell = meta.crossCellPx;
    const lineColor =
      'color-mix(in srgb, var(--neuron-muted) 18%, color-mix(in srgb, var(--neuron-border) 56%, transparent))';
    return {
      backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
      backgroundSize: `${cell}px ${cell}px`,
      backgroundPosition: '0 0',
    };
  }

  if (pattern === 'checkered') {
    const tile = meta.checkeredCellPx * 2;
    const checkerColor =
      'color-mix(in srgb, var(--neuron-muted) 9%, color-mix(in srgb, var(--neuron-surface) 58%, transparent))';
    return {
      backgroundImage: `repeating-conic-gradient(${checkerColor} 0% 25%, transparent 0% 50%)`,
      backgroundSize: `${tile}px ${tile}px`,
      backgroundPosition: '0 0',
    };
  }

  if (pattern === 'polka') {
    const spacing = meta.polkaSpacingPx;
    const half = spacing / 2;
    const r = meta.polkaDotRadiusPx;
    const rFade = Number((r + 0.45).toFixed(2));
    const dotColor = 'color-mix(in srgb, var(--neuron-muted) 25%, transparent)';
    return {
      backgroundImage: `radial-gradient(circle, ${dotColor} ${r}px, transparent ${rFade}px), radial-gradient(circle, ${dotColor} ${r}px, transparent ${rFade}px)`,
      backgroundSize: `${spacing}px ${spacing}px`,
      backgroundPosition: `0 0, ${half}px ${half}px`,
    };
  }

  const mutedRgb = parseColorRgb(palette?.muted, [158, 158, 166]);
  const textRgb = parseColorRgb(palette?.text, [255, 255, 255]);
  const accentRgb = parseColorRgb(palette?.accent, [244, 75, 122]);
  const borderRgb = parseColorRgb(palette?.border, [72, 72, 82]);

  const mutedHex = rgbToHex(mutedRgb);
  const softStoneHex = rgbToHex(mixRgb(borderRgb, textRgb, 0.38));
  const accentHex = rgbToHex(accentRgb);

  if (pattern === 'grain') {
    const tile = meta.grainTilePx;
    const grainRgb = mixRgb(mutedRgb, textRgb, 0.45);
    const nr = (grainRgb[0] / 255).toFixed(3);
    const ng = (grainRgb[1] / 255).toFixed(3);
    const nb = (grainRgb[2] / 255).toFixed(3);
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tile} ${tile}" width="${tile}" height="${tile}">`,
      `<defs>`,
      `<filter id="ng" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">`,
      `<feTurbulence type="fractalNoise" baseFrequency="${meta.grainBaseFreq}" numOctaves="3" seed="7" stitchTiles="stitch"/>`,
      `<feColorMatrix type="matrix" values="0 0 0 0 ${nr}  0 0 0 0 ${ng}  0 0 0 0 ${nb}  0.34 0 0 0 -0.10"/>`,
      `</filter>`,
      `</defs>`,
      `<rect width="${tile}" height="${tile}" filter="url(#ng)"/>`,
      `</svg>`,
    ].join('');
    return {
      backgroundImage: svgDataUrl(svg),
      backgroundSize: `${tile}px ${tile}px`,
      backgroundPosition: '0 0',
    };
  }

  if (pattern === 'terrazzo') {
    const tile = meta.terrazzoTilePx;
    const chipColor = (kind: 0 | 1 | 2) =>
      kind === 2 ? accentHex : kind === 1 ? softStoneHex : mutedHex;
    const chipOpacity = (kind: 0 | 1 | 2) =>
      kind === 2 ? '0.18' : kind === 1 ? '0.13' : '0.17';
    const polys = TERRAZZO_CHIPS.map(
      (chip) =>
        `<polygon points="${chip.poly}" fill="${chipColor(chip.kind)}" fill-opacity="${chipOpacity(chip.kind)}"/>`,
    ).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${tile}" height="${tile}">${polys}</svg>`;
    return {
      backgroundImage: svgDataUrl(svg),
      backgroundSize: `${tile}px ${tile}px`,
      backgroundPosition: '0 0',
    };
  }

  if (pattern === 'honeycomb') {
    const w = meta.honeycombWidthPx;
    const h = meta.honeycombHeightPx;
    const strokeHex = rgbToHex(mixRgb(borderRgb, mutedRgb, 0.5));
    const sw = size === 'small' ? 0.9 : size === 'large' ? 1.25 : 1.05;
    // Exact flat-top hex unit tile (viewBox 48 x 27.7128) drawing every edge once
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 27.7128" width="${w}" height="${h}">`,
      `<path d="M0 13.8564L8 0H24L32 13.8564H48M0 13.8564L8 27.7128M32 13.8564L24 27.7128" fill="none" stroke="${strokeHex}" stroke-opacity="0.28" stroke-width="${sw}" stroke-linecap="square" stroke-linejoin="miter"/>`,
      `</svg>`,
    ].join('');
    return {
      backgroundImage: svgDataUrl(svg),
      backgroundSize: `${w}px ${h}px`,
      backgroundPosition: '0 0',
    };
  }

  // topographic
  const tile = meta.topographicTilePx;
  const sw = size === 'small' ? 0.95 : size === 'large' ? 1.2 : 1.05;
  const basePaths = TOPO_BASE_PATHS.map(
    (d) =>
      `<path d="${d}" fill="none" stroke="${mutedHex}" stroke-opacity="0.18" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
  ).join('');
  const summitPaths = TOPO_SUMMIT_PATHS.map(
    (d) =>
      `<path d="${d}" fill="none" stroke="${accentHex}" stroke-opacity="0.16" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${tile}" height="${tile}">${basePaths}${summitPaths}</svg>`;
  return {
    backgroundImage: svgDataUrl(svg),
    backgroundSize: `${tile}px ${tile}px`,
    backgroundPosition: '0 0',
  };
}
