export interface StrokePoint {
  x: number;
  y: number;
  pressure?: number;
  t?: number;
}

export type Stroke = StrokePoint[];

export type RecognitionMode = 'auto' | 'math' | 'text';

export type SymbolCategory = 'math' | 'digit' | 'letter' | 'punct';

export interface RecognizedCandidate {
  symbol: string;
  latex: string;
  score: number;
  category: SymbolCategory;
}

export interface RecognizedCluster {
  clusterIndex: number;
  best: RecognizedCandidate;
  candidates: RecognizedCandidate[];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface RecognitionResult {
  text: string;
  latexText: string;
  clusters: RecognizedCluster[];
}

interface CloudPoint {
  x: number;
  y: number;
  strokeId: number;
}

interface TemplateDef {
  symbol: string;
  latex: string;
  category: SymbolCategory;
  strokes: Array<Array<[number, number]>>;
  aspectBias?: 'flat' | 'tall' | 'square';
  /** Expected relative height/width or shape check */
  requireFlat?: boolean;
}

interface PreparedTemplate extends TemplateDef {
  cloud: CloudPoint[];
  aspect: number;
}

const CLOUD_POINT_COUNT = 32;

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function strokePathLength(pts: Array<{ x: number; y: number }>): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

function resampleSingleStroke(
  pts: Array<{ x: number; y: number }>,
  targetCount: number,
): Array<{ x: number; y: number }> {
  if (pts.length === 0) return [];
  if (pts.length === 1 || targetCount <= 1) {
    return Array.from({ length: Math.max(1, targetCount) }, () => ({
      x: pts[0].x,
      y: pts[0].y,
    }));
  }
  const totalLen = strokePathLength(pts);
  if (totalLen < 1e-4) {
    return Array.from({ length: targetCount }, () => ({
      x: pts[0].x,
      y: pts[0].y,
    }));
  }

  const out: Array<{ x: number; y: number }> = [{ x: pts[0].x, y: pts[0].y }];
  const step = totalLen / (targetCount - 1);
  let accum = 0;
  let prev = pts[0];

  for (let i = 1; i < pts.length; i++) {
    let curr = pts[i];
    let seg = dist(prev, curr);
    while (accum + seg >= step && out.length < targetCount) {
      const t = (step - accum) / Math.max(seg, 1e-6);
      const nx = prev.x + t * (curr.x - prev.x);
      const ny = prev.y + t * (curr.y - prev.y);
      const inserted = { x: nx, y: ny };
      out.push(inserted);
      prev = inserted;
      seg = dist(prev, curr);
      accum = 0;
    }
    accum += seg;
    prev = curr;
  }

  while (out.length < targetCount) {
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

function normalizeStrokesToCloud(
  strokes: Array<Array<{ x: number; y: number }>>,
  pointBudget = CLOUD_POINT_COUNT,
): { cloud: CloudPoint[]; aspect: number; width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const cleanStrokes = strokes.filter((s) => s.length > 0);
  if (cleanStrokes.length === 0) {
    return { cloud: [], aspect: 1, width: 0, height: 0 };
  }

  for (const s of cleanStrokes) {
    for (const p of s) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }

  const width = Math.max(1e-4, maxX - minX);
  const height = Math.max(1e-4, maxY - minY);
  const scale = Math.max(width, height, 1e-4);
  const aspect = width / height;

  // Center inside [0, 1] x [0, 1] preserving aspect ratio
  const offsetX = (1 - width / scale) / 2;
  const offsetY = (1 - height / scale) / 2;

  const lengths = cleanStrokes.map((s) => Math.max(strokePathLength(s), 1e-3));
  const totalLen = lengths.reduce((acc, v) => acc + v, 0);

  // Allocate points per stroke proportional to length (at least 2 points each when possible)
  const counts = cleanStrokes.map((_, idx) =>
    Math.max(2, Math.round((lengths[idx] / totalLen) * pointBudget)),
  );
  let sumCounts = counts.reduce((a, b) => a + b, 0);
  while (sumCounts > pointBudget) {
    const maxIdx = counts.indexOf(Math.max(...counts));
    if (counts[maxIdx] <= 2) break;
    counts[maxIdx] -= 1;
    sumCounts -= 1;
  }
  while (sumCounts < pointBudget) {
    const maxIdx = lengths.indexOf(Math.max(...lengths));
    counts[maxIdx] += 1;
    sumCounts += 1;
  }

  const cloud: CloudPoint[] = [];
  cleanStrokes.forEach((s, strokeId) => {
    const scaled = s.map((p) => ({
      x: (p.x - minX) / scale + offsetX,
      y: (p.y - minY) / scale + offsetY,
    }));
    const resampled = resampleSingleStroke(scaled, counts[strokeId]);
    for (const pt of resampled) {
      cloud.push({ x: pt.x, y: pt.y, strokeId });
    }
  });

  return { cloud, aspect, width, height };
}

function greedyCloudDistance(a: CloudPoint[], b: CloudPoint[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return Infinity;
  const matched = new Uint8Array(b.length);
  let sum = 0;

  for (let i = 0; i < n; i++) {
    let bestD = Infinity;
    let bestJ = -1;
    const pa = a[i];
    for (let j = 0; j < b.length; j++) {
      if (matched[j]) continue;
      const d = dist(pa, b[j]);
      if (d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    if (bestJ !== -1) {
      matched[bestJ] = 1;
      // Slight weight decay later points is optional; uniform works reliably for symbols
      sum += bestD;
    }
  }
  return sum / n;
}

function cloudMatchScore(user: CloudPoint[], tpl: CloudPoint[]): number {
  const d1 = greedyCloudDistance(user, tpl);
  const d2 = greedyCloudDistance(tpl, user);
  return Math.max(d1, d2) * 0.6 + ((d1 + d2) / 2) * 0.4;
}

function tupleStrokesToPoints(
  strokes: Array<Array<[number, number]>>,
): Array<Array<{ x: number; y: number }>> {
  return strokes.map((s) => s.map(([x, y]) => ({ x, y })));
}

/**
 * Canonical multi-stroke templates across math symbols, digits, and letters.
 * Coordinates are in arbitrary [0..100] canvas space (auto-normalized with aspect preserved).
 */
const RAW_TEMPLATES: TemplateDef[] = [
  // --- Math & Operations ---
  {
    symbol: '+',
    latex: '+',
    category: 'math',
    strokes: [
      [[15, 50], [85, 50]],
      [[50, 15], [50, 85]],
    ],
  },
  {
    symbol: '-',
    latex: '-',
    category: 'math',
    requireFlat: true,
    strokes: [[[10, 50], [90, 50]]],
  },
  {
    symbol: '=',
    latex: '=',
    category: 'math',
    strokes: [
      [[15, 35], [85, 35]],
      [[15, 65], [85, 65]],
    ],
  },
  {
    symbol: '×',
    latex: '\\times',
    category: 'math',
    strokes: [
      [[20, 20], [80, 80]],
      [[80, 20], [20, 80]],
    ],
  },
  {
    symbol: '÷',
    latex: '\\div',
    category: 'math',
    strokes: [
      [[15, 50], [85, 50]],
      [[48, 22], [52, 22]],
      [[48, 78], [52, 78]],
    ],
  },
  {
    symbol: '≠',
    latex: '\\neq',
    category: 'math',
    strokes: [
      [[15, 36], [85, 36]],
      [[15, 64], [85, 64]],
      [[72, 15], [28, 85]],
    ],
  },
  {
    symbol: '±',
    latex: '\\pm',
    category: 'math',
    strokes: [
      [[18, 42], [82, 42]],
      [[50, 14], [50, 68]],
      [[18, 84], [82, 84]],
    ],
  },
  {
    symbol: '<',
    latex: '<',
    category: 'math',
    strokes: [[[78, 18], [22, 50], [78, 82]]],
  },
  {
    symbol: '>',
    latex: '>',
    category: 'math',
    strokes: [[[22, 18], [78, 50], [22, 82]]],
  },
  {
    symbol: '≤',
    latex: '\\le',
    category: 'math',
    strokes: [
      [[78, 15], [22, 42], [78, 68]],
      [[20, 85], [80, 85]],
    ],
  },
  {
    symbol: '≥',
    latex: '\\ge',
    category: 'math',
    strokes: [
      [[22, 15], [78, 42], [22, 68]],
      [[20, 85], [80, 85]],
    ],
  },
  {
    symbol: '≈',
    latex: '\\approx',
    category: 'math',
    strokes: [
      [[15, 36], [35, 26], [65, 44], [85, 34]],
      [[15, 66], [35, 56], [65, 74], [85, 64]],
    ],
  },
  {
    symbol: '√',
    latex: '\\sqrt{}',
    category: 'math',
    strokes: [[[12, 56], [32, 86], [58, 16], [94, 16]]],
  },
  {
    symbol: '√',
    latex: '\\sqrt{}',
    category: 'math',
    strokes: [[[15, 54], [36, 86], [64, 16]]],
  },
  {
    symbol: '∑',
    latex: '\\sum',
    category: 'math',
    strokes: [[[82, 16], [20, 16], [54, 50], [20, 84], [82, 84]]],
  },
  {
    symbol: '∫',
    latex: '\\int',
    category: 'math',
    aspectBias: 'tall',
    strokes: [[[68, 14], [55, 10], [50, 26], [50, 74], [45, 90], [32, 86]]],
  },
  {
    symbol: '∞',
    latex: '\\infty',
    category: 'math',
    strokes: [
      [
        [50, 50],
        [34, 30],
        [14, 34],
        [12, 54],
        [24, 70],
        [42, 62],
        [58, 38],
        [76, 30],
        [88, 46],
        [86, 66],
        [66, 70],
        [50, 50],
      ],
    ],
  },
  {
    symbol: 'π',
    latex: '\\pi',
    category: 'math',
    strokes: [
      [[14, 24], [86, 24]],
      [[34, 24], [34, 84]],
      [[66, 24], [66, 84]],
    ],
  },
  {
    symbol: 'π',
    latex: '\\pi',
    category: 'math',
    strokes: [
      [[14, 26], [86, 26]],
      [[36, 26], [30, 84]],
      [[66, 26], [70, 84]],
    ],
  },
  {
    symbol: 'Δ',
    latex: '\\Delta',
    category: 'math',
    strokes: [[[50, 14], [14, 84], [86, 84], [50, 14]]],
  },
  {
    symbol: 'α',
    latex: '\\alpha',
    category: 'math',
    strokes: [
      [[80, 26], [58, 66], [36, 82], [18, 68], [18, 36], [38, 22], [60, 44], [78, 80]],
    ],
  },
  {
    symbol: 'θ',
    latex: '\\theta',
    category: 'math',
    strokes: [
      [[50, 12], [26, 28], [22, 62], [44, 88], [72, 76], [78, 40], [50, 12]],
      [[24, 50], [76, 50]],
    ],
  },
  {
    symbol: '(',
    latex: '(',
    category: 'punct',
    aspectBias: 'tall',
    strokes: [[[64, 12], [40, 32], [36, 50], [40, 68], [64, 88]]],
  },
  {
    symbol: ')',
    latex: ')',
    category: 'punct',
    aspectBias: 'tall',
    strokes: [[[36, 12], [60, 32], [64, 50], [60, 68], [36, 88]]],
  },
  {
    symbol: '/',
    latex: '/',
    category: 'math',
    strokes: [[[74, 14], [26, 86]]],
  },
  {
    symbol: '^',
    latex: '^',
    category: 'math',
    strokes: [[[22, 74], [50, 22], [78, 74]]],
  },
  {
    symbol: '.',
    latex: '.',
    category: 'punct',
    strokes: [[[46, 46], [54, 54]]],
  },

  // --- Digits 0-9 ---
  {
    symbol: '0',
    latex: '0',
    category: 'digit',
    strokes: [[[50, 14], [24, 30], [22, 68], [50, 86], [78, 68], [76, 30], [50, 14]]],
  },
  {
    symbol: '1',
    latex: '1',
    category: 'digit',
    aspectBias: 'tall',
    strokes: [[[50, 14], [50, 86]]],
  },
  {
    symbol: '1',
    latex: '1',
    category: 'digit',
    strokes: [
      [[30, 32], [50, 14], [50, 86]],
      [[30, 86], [70, 86]],
    ],
  },
  {
    symbol: '2',
    latex: '2',
    category: 'digit',
    strokes: [[[24, 30], [44, 14], [72, 24], [68, 48], [22, 84], [80, 84]]],
  },
  {
    symbol: '3',
    latex: '3',
    category: 'digit',
    strokes: [[[26, 22], [66, 16], [72, 36], [42, 48], [74, 62], [68, 84], [24, 80]]],
  },
  {
    symbol: '4',
    latex: '4',
    category: 'digit',
    strokes: [
      [[56, 14], [20, 58], [80, 58]],
      [[64, 14], [64, 86]],
    ],
  },
  {
    symbol: '4',
    latex: '4',
    category: 'digit',
    strokes: [[[26, 16], [26, 56], [78, 56]], [[70, 16], [70, 86]]],
  },
  {
    symbol: '5',
    latex: '5',
    category: 'digit',
    strokes: [[[76, 16], [28, 16], [26, 46], [64, 46], [78, 66], [60, 84], [24, 80]]],
  },
  {
    symbol: '5',
    latex: '5',
    category: 'digit',
    strokes: [
      [[28, 16], [26, 46], [66, 46], [76, 68], [56, 84], [24, 80]],
      [[28, 16], [76, 16]],
    ],
  },
  {
    symbol: '6',
    latex: '6',
    category: 'digit',
    strokes: [[[68, 16], [34, 34], [24, 68], [46, 86], [74, 72], [66, 50], [30, 54]]],
  },
  {
    symbol: '7',
    latex: '7',
    category: 'digit',
    strokes: [[[20, 18], [80, 18], [38, 86]]],
  },
  {
    symbol: '7',
    latex: '7',
    category: 'digit',
    strokes: [
      [[20, 18], [80, 18], [38, 86]],
      [[34, 52], [68, 52]],
    ],
  },
  {
    symbol: '8',
    latex: '8',
    category: 'digit',
    strokes: [
      [[52, 16], [28, 28], [46, 48], [74, 64], [56, 86], [26, 74], [46, 48], [72, 28], [52, 16]],
    ],
  },
  {
    symbol: '9',
    latex: '9',
    category: 'digit',
    strokes: [[[72, 30], [46, 14], [24, 30], [34, 52], [72, 44], [74, 18], [70, 86]]],
  },

  // --- Lowercase & Uppercase Letters ---
  {
    symbol: 'a',
    latex: 'a',
    category: 'letter',
    strokes: [[[70, 34], [40, 26], [22, 50], [36, 78], [68, 66], [72, 34], [74, 80]]],
  },
  {
    symbol: 'A',
    latex: 'A',
    category: 'letter',
    strokes: [
      [[50, 14], [18, 84]],
      [[50, 14], [82, 84]],
      [[30, 58], [70, 58]],
    ],
  },
  {
    symbol: 'b',
    latex: 'b',
    category: 'letter',
    strokes: [[[28, 12], [28, 84], [60, 82], [74, 62], [58, 46], [28, 54]]],
  },
  {
    symbol: 'B',
    latex: 'B',
    category: 'letter',
    strokes: [
      [[26, 14], [26, 86]],
      [[26, 14], [66, 18], [68, 42], [26, 48], [72, 58], [70, 82], [26, 86]],
    ],
  },
  {
    symbol: 'c',
    latex: 'c',
    category: 'letter',
    strokes: [[[74, 30], [44, 22], [22, 50], [44, 78], [74, 70]]],
  },
  {
    symbol: 'd',
    latex: 'd',
    category: 'letter',
    strokes: [[[70, 48], [40, 44], [22, 64], [38, 84], [70, 72], [72, 12], [72, 86]]],
  },
  {
    symbol: 'D',
    latex: 'D',
    category: 'letter',
    strokes: [
      [[26, 14], [26, 86]],
      [[26, 14], [68, 28], [76, 50], [68, 72], [26, 86]],
    ],
  },
  {
    symbol: 'e',
    latex: 'e',
    category: 'letter',
    strokes: [[[24, 52], [74, 48], [68, 26], [38, 26], [22, 52], [38, 78], [74, 72]]],
  },
  {
    symbol: 'E',
    latex: 'E',
    category: 'letter',
    strokes: [
      [[26, 14], [26, 86]],
      [[26, 14], [76, 14]],
      [[26, 50], [64, 50]],
      [[26, 86], [76, 86]],
    ],
  },
  {
    symbol: 'f',
    latex: 'f',
    category: 'letter',
    strokes: [
      [[72, 18], [52, 12], [44, 28], [44, 86]],
      [[24, 46], [68, 46]],
    ],
  },
  {
    symbol: 'F',
    latex: 'F',
    category: 'letter',
    strokes: [
      [[26, 14], [26, 86]],
      [[26, 14], [76, 14]],
      [[26, 50], [64, 50]],
    ],
  },
  {
    symbol: 'g',
    latex: 'g',
    category: 'letter',
    strokes: [[[72, 32], [42, 24], [24, 44], [42, 62], [72, 46], [72, 82], [44, 92], [24, 80]]],
  },
  {
    symbol: 'G',
    latex: 'G',
    category: 'letter',
    strokes: [[[76, 26], [48, 14], [22, 42], [34, 80], [72, 78], [76, 52], [52, 52]]],
  },
  {
    symbol: 'h',
    latex: 'h',
    category: 'letter',
    strokes: [[[28, 12], [28, 84], [42, 52], [68, 48], [72, 84]]],
  },
  {
    symbol: 'H',
    latex: 'H',
    category: 'letter',
    strokes: [
      [[24, 14], [24, 86]],
      [[76, 14], [76, 86]],
      [[24, 50], [76, 50]],
    ],
  },
  {
    symbol: 'i',
    latex: 'i',
    category: 'letter',
    aspectBias: 'tall',
    strokes: [
      [[50, 38], [50, 86]],
      [[48, 16], [52, 18]],
    ],
  },
  {
    symbol: 'I',
    latex: 'I',
    category: 'letter',
    strokes: [
      [[28, 16], [72, 16]],
      [[50, 16], [50, 84]],
      [[28, 84], [72, 84]],
    ],
  },
  {
    symbol: 'j',
    latex: 'j',
    category: 'letter',
    strokes: [
      [[58, 34], [58, 78], [40, 88], [24, 74]],
      [[56, 14], [60, 16]],
    ],
  },
  {
    symbol: 'J',
    latex: 'J',
    category: 'letter',
    strokes: [[[68, 14], [68, 72], [46, 86], [24, 72]]],
  },
  {
    symbol: 'k',
    latex: 'k',
    category: 'letter',
    strokes: [
      [[26, 14], [26, 86]],
      [[70, 34], [26, 60], [74, 86]],
    ],
  },
  {
    symbol: 'K',
    latex: 'K',
    category: 'letter',
    strokes: [
      [[26, 14], [26, 86]],
      [[76, 14], [26, 50], [78, 86]],
    ],
  },
  {
    symbol: 'l',
    latex: 'l',
    category: 'letter',
    aspectBias: 'tall',
    strokes: [[[46, 14], [46, 76], [62, 86]]],
  },
  {
    symbol: 'L',
    latex: 'L',
    category: 'letter',
    strokes: [[[26, 14], [26, 84], [78, 84]]],
  },
  {
    symbol: 'm',
    latex: 'm',
    category: 'letter',
    strokes: [[[16, 80], [16, 36], [38, 38], [50, 80], [50, 38], [74, 38], [84, 80]]],
  },
  {
    symbol: 'M',
    latex: 'M',
    category: 'letter',
    strokes: [[[18, 84], [24, 16], [50, 56], [76, 16], [82, 84]]],
  },
  {
    symbol: 'n',
    latex: 'n',
    category: 'letter',
    strokes: [[[24, 82], [26, 36], [54, 30], [74, 48], [76, 82]]],
  },
  {
    symbol: 'N',
    latex: 'N',
    category: 'letter',
    strokes: [[[22, 84], [22, 16], [78, 84], [78, 16]]],
  },
  {
    symbol: 'o',
    latex: 'o',
    category: 'letter',
    strokes: [[[50, 26], [24, 42], [26, 70], [54, 78], [76, 58], [70, 32], [50, 26]]],
  },
  {
    symbol: 'p',
    latex: 'p',
    category: 'letter',
    strokes: [[[28, 26], [28, 90]], [[28, 34], [62, 26], [76, 46], [58, 64], [28, 58]]],
  },
  {
    symbol: 'q',
    latex: 'q',
    category: 'letter',
    strokes: [[[70, 32], [40, 26], [24, 46], [42, 64], [70, 48], [72, 90], [84, 78]]],
  },
  {
    symbol: 'r',
    latex: 'r',
    category: 'letter',
    strokes: [[[28, 80], [28, 30], [52, 28], [74, 36]]],
  },
  {
    symbol: 'R',
    latex: 'R',
    category: 'letter',
    strokes: [
      [[26, 14], [26, 86]],
      [[26, 14], [68, 22], [68, 46], [26, 50], [74, 86]],
    ],
  },
  {
    symbol: 's',
    latex: 's',
    category: 'letter',
    strokes: [[[72, 22], [44, 16], [26, 30], [48, 48], [74, 64], [58, 82], [24, 76]]],
  },
  {
    symbol: 't',
    latex: 't',
    category: 'letter',
    strokes: [
      [[48, 14], [48, 78], [66, 84]],
      [[26, 40], [72, 40]],
    ],
  },
  {
    symbol: 'T',
    latex: 'T',
    category: 'letter',
    strokes: [
      [[16, 18], [84, 18]],
      [[50, 18], [50, 86]],
    ],
  },
  {
    symbol: 'u',
    latex: 'u',
    category: 'letter',
    strokes: [[[24, 24], [26, 68], [50, 80], [74, 66], [74, 24]]],
  },
  {
    symbol: 'v',
    latex: 'v',
    category: 'letter',
    strokes: [[[20, 22], [50, 82], [80, 22]]],
  },
  {
    symbol: 'w',
    latex: 'w',
    category: 'letter',
    strokes: [[[14, 22], [32, 80], [50, 40], [68, 80], [86, 22]]],
  },
  {
    symbol: 'x',
    latex: 'x',
    category: 'letter',
    strokes: [
      [[24, 24], [76, 78]],
      [[76, 24], [24, 78]],
    ],
  },
  {
    symbol: 'y',
    latex: 'y',
    category: 'letter',
    strokes: [
      [[24, 22], [48, 56]],
      [[78, 22], [32, 88]],
    ],
  },
  {
    symbol: 'y',
    latex: 'y',
    category: 'letter',
    strokes: [[[24, 22], [46, 56], [76, 22], [74, 78], [46, 90], [26, 78]]],
  },
  {
    symbol: 'z',
    latex: 'z',
    category: 'letter',
    strokes: [[[22, 22], [78, 22], [22, 80], [78, 80]]],
  },
];

const PREPARED_TEMPLATES: PreparedTemplate[] = RAW_TEMPLATES.map((tpl) => {
  const norm = normalizeStrokesToCloud(tupleStrokesToPoints(tpl.strokes));
  return {
    ...tpl,
    cloud: norm.cloud,
    aspect: norm.aspect,
  };
});

interface StrokeBBox {
  stroke: Stroke;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

function getStrokeBBox(stroke: Stroke): StrokeBBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of stroke) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  return {
    stroke,
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function shouldMergeBBoxes(a: StrokeBBox, b: StrokeBBox, scaleHint: number): boolean {
  const overlapX = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  const minW = Math.min(a.width, b.width);
  const gapY = Math.max(0, Math.max(a.minY, b.minY) - Math.min(a.maxY, b.maxY));

  const xOverlapRatio = overlapX / Math.max(minW, 1);
  const horizontalCentersClose = Math.abs(a.cx - b.cx) < Math.max(a.width, b.width, scaleHint * 0.45) * 0.55;

  // Standard multi-stroke glyph (+, =, ≠, ÷, ×, A, E, H, K, T, π, θ, ≤, ≥)
  if ((xOverlapRatio > 0.2 || horizontalCentersClose) && gapY < Math.max(scaleHint * 0.75, 48)) {
    return true;
  }

  return false;
}

export function segmentHandwritingStrokes(strokes: Stroke[]): Array<{
  strokes: Stroke[];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
}> {
  const valid = strokes.filter((s) => s.length > 0);
  if (valid.length === 0) return [];

  const boxes = valid.map(getStrokeBBox);
  const sizes = boxes.map((b) => Math.max(b.width, b.height)).sort((a, b) => a - b);
  const scaleHint = sizes[Math.floor(sizes.length / 2)] || 48;

  // Union-Find clustering
  const parent = boxes.map((_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (shouldMergeBBoxes(boxes[i], boxes[j], scaleHint)) {
        union(i, j);
      }
    }
  }

  const groups = new Map<number, StrokeBBox[]>();
  boxes.forEach((b, idx) => {
    const r = find(idx);
    const list = groups.get(r) ?? [];
    list.push(b);
    groups.set(r, list);
  });

  const clusters = Array.from(groups.values()).map((items) => {
    const minX = Math.min(...items.map((it) => it.minX));
    const minY = Math.min(...items.map((it) => it.minY));
    const maxX = Math.max(...items.map((it) => it.maxX));
    const maxY = Math.max(...items.map((it) => it.maxY));
    return {
      strokes: items.map((it) => it.stroke),
      bbox: { minX, minY, maxX, maxY },
    };
  });

  clusters.sort((a, b) => a.bbox.minX - b.bbox.minX);
  return clusters;
}

function getDirectionalPenalty(
  tpl: PreparedTemplate,
  strokes: Stroke[],
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
): number {
  const width = Math.max(1, bbox.maxX - bbox.minX);
  const height = Math.max(1, bbox.maxY - bbox.minY);
  const s0 = strokes[0];
  if (!s0 || s0.length < 2) return 0;

  const first = s0[0];
  const last = s0[s0.length - 1];
  const normX = (x: number) => (x - bbox.minX) / width;
  const normY = (y: number) => (y - bbox.minY) / height;

  // Break < vs > symmetry using midpoint X vs endpoints X
  if (tpl.symbol === '<' || tpl.symbol === '>' || tpl.symbol === '≤' || tpl.symbol === '≥') {
    const mid = s0[Math.floor(s0.length / 2)];
    const midX = normX(mid.x);
    const endAvgX = (normX(first.x) + normX(last.x)) / 2;
    const pointsLeft = midX < endAvgX;
    if ((tpl.symbol === '<' || tpl.symbol === '≤') && !pointsLeft) return 0.55;
    if ((tpl.symbol === '>' || tpl.symbol === '≥') && pointsLeft) return 0.55;
  }

  // Break ( vs ) symmetry
  if (tpl.symbol === '(' || tpl.symbol === ')') {
    const mid = s0[Math.floor(s0.length / 2)];
    const midX = normX(mid.x);
    const endAvgX = (normX(first.x) + normX(last.x)) / 2;
    const bulgesLeft = midX < endAvgX;
    if (tpl.symbol === '(' && !bulgesLeft) return 0.5;
    if (tpl.symbol === ')' && bulgesLeft) return 0.5;
  }

  // Break ^ vs v symmetry
  if (tpl.symbol === '^' || tpl.symbol === 'v') {
    const mid = s0[Math.floor(s0.length / 2)];
    const midY = normY(mid.y);
    const endAvgY = (normY(first.y) + normY(last.y)) / 2;
    const apexUp = midY < endAvgY;
    if (tpl.symbol === '^' && !apexUp) return 0.6;
    if (tpl.symbol === 'v' && apexUp) return 0.6;
  }

  // Break u vs n symmetry
  if (tpl.symbol === 'u' || tpl.symbol === 'n') {
    const mid = s0[Math.floor(s0.length / 2)];
    const midY = normY(mid.y);
    const endAvgY = (normY(first.y) + normY(last.y)) / 2;
    const cupBottom = midY > endAvgY;
    if (tpl.symbol === 'u' && !cupBottom) return 0.45;
    if (tpl.symbol === 'n' && cupBottom) return 0.45;
  }

  // Break 6 vs 9 symmetry by vertical center of mass of points
  if (tpl.symbol === '6' || tpl.symbol === '9') {
    let sumY = 0;
    let count = 0;
    for (const s of strokes) {
      for (const p of s) {
        sumY += normY(p.y);
        count++;
      }
    }
    const meanY = sumY / Math.max(count, 1);
    if (tpl.symbol === '6' && meanY < 0.48) return 0.45;
    if (tpl.symbol === '9' && meanY > 0.52) return 0.45;
  }

  return 0;
}

export function classifySymbolCluster(
  strokes: Stroke[],
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  mode: RecognitionMode = 'auto',
): RecognizedCandidate[] {
  const cleanStrokes = strokes.filter((s) => s.length > 0);
  if (cleanStrokes.length === 0) return [];

  const width = bbox.maxX - bbox.minX;
  const height = bbox.maxY - bbox.minY;

  // Tiny single-tap dot -> period '.'
  if (cleanStrokes.length === 1 && Math.max(width, height) <= 10) {
    return [
      { symbol: '.', latex: '.', score: 0.99, category: 'punct' },
      { symbol: '·', latex: '\\cdot', score: 0.72, category: 'math' },
    ];
  }

  // Very flat horizontal single stroke -> minus '-'
  if (cleanStrokes.length === 1 && width > 24 && height < Math.max(12, width * 0.24)) {
    return [
      { symbol: '-', latex: '-', score: 0.96, category: 'math' },
      { symbol: '−', latex: '-', score: 0.88, category: 'math' },
      { symbol: '_', latex: '_', score: 0.65, category: 'punct' },
    ];
  }

  // Very tall vertical single stroke -> '1' or 'l' or '∫'
  const norm = normalizeStrokesToCloud(cleanStrokes);
  const userStrokeCount = cleanStrokes.length;

  const bestBySymbol = new Map<string, RecognizedCandidate>();

  for (const tpl of PREPARED_TEMPLATES) {
    if (tpl.requireFlat && norm.aspect < 2.2) continue;

    const cloudDist = cloudMatchScore(norm.cloud, tpl.cloud);
    const strokePenalty = Math.abs(userStrokeCount - tpl.strokes.length) * 0.13;
    const aspectDiff = Math.abs(Math.log(Math.max(norm.aspect, 0.12) / Math.max(tpl.aspect, 0.12)));
    const aspectPenalty = Math.min(0.45, aspectDiff * 0.14);
    const dirPenalty = getDirectionalPenalty(tpl, cleanStrokes, bbox);

    let modeBonus = 0;
    if (mode === 'math') {
      if (tpl.category === 'math' || tpl.category === 'digit') modeBonus = -0.05;
      else if (['x', 'y', 'z', 'a', 'b', 'c', 'n', 'k'].includes(tpl.symbol)) modeBonus = -0.02;
      else modeBonus = 0.09;
    } else if (mode === 'text') {
      if (tpl.category === 'letter' || tpl.category === 'digit') modeBonus = -0.04;
      else if (tpl.category === 'math') modeBonus = 0.08;
    }

    const totalCost = Math.max(
      0,
      cloudDist + strokePenalty + aspectPenalty + dirPenalty + modeBonus,
    );
    const confidence = Math.max(0.01, Math.min(0.99, 1 / (1 + totalCost * 3.1)));

    const existing = bestBySymbol.get(tpl.symbol);
    if (!existing || confidence > existing.score) {
      bestBySymbol.set(tpl.symbol, {
        symbol: tpl.symbol,
        latex: tpl.latex,
        score: confidence,
        category: tpl.category,
      });
    }
  }

  return Array.from(bestBySymbol.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

export function recognizeHandwritingStrokes(
  strokes: Stroke[],
  mode: RecognitionMode = 'auto',
): RecognitionResult {
  const clusters = segmentHandwritingStrokes(strokes);
  if (clusters.length === 0) {
    return { text: '', latexText: '', clusters: [] };
  }

  const recognized: RecognizedCluster[] = [];
  clusters.forEach((cluster, idx) => {
    const candidates = classifySymbolCluster(cluster.strokes, cluster.bbox, mode);
    if (candidates.length === 0) return;
    recognized.push({
      clusterIndex: idx,
      best: candidates[0],
      candidates,
      bbox: cluster.bbox,
    });
  });

  if (recognized.length === 0) {
    return { text: '', latexText: '', clusters: [] };
  }

  const widths = recognized.map((c) => Math.max(18, c.bbox.maxX - c.bbox.minX)).sort((a, b) => a - b);
  const medianWidth = widths[Math.floor(widths.length / 2)] || 36;
  const spaceThreshold = Math.max(32, medianWidth * 0.85);

  let text = '';
  let latexText = '';

  recognized.forEach((cluster, idx) => {
    if (idx > 0) {
      const prev = recognized[idx - 1];
      const gap = cluster.bbox.minX - prev.bbox.maxX;
      if (gap > spaceThreshold) {
        text += ' ';
        latexText += ' ';
      } else if (
        latexText.length > 0 &&
        /\\[a-zA-Z]+$/.test(latexText) &&
        /^[a-zA-Z0-9]/.test(cluster.best.latex)
      ) {
        latexText += ' ';
      }
    }
    text += cluster.best.symbol;
    latexText += cluster.best.latex;
  });

  return {
    text,
    latexText: latexText.trim(),
    clusters: recognized,
  };
}
