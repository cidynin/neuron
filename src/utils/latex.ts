import katex from 'katex';

export interface LatexRenderResult {
  html: string;
  ok: boolean;
}

export interface LatexSymbolItem {
  label: string;
  tex: string;
  cursorBack?: number;
  title: string;
  command?: string;
  aliases?: string[];
  templateId?: LatexSlotTemplateId;
}

export interface LatexSymbolGroup {
  id: string;
  label: string;
  items: LatexSymbolItem[];
}

export interface LatexCommandEntry {
  command: string;
  tex: string;
  label: string;
  title: string;
  category: string;
  aliases: string[];
  templateId?: LatexSlotTemplateId;
}

export type LatexSlotTemplateId =
  | 'frac'
  | 'sqrt'
  | 'nthroot'
  | 'pow'
  | 'sub'
  | 'int'
  | 'sum'
  | 'prod'
  | 'lim'
  | 'binom'
  | 'pmatrix'
  | 'cases'
  | 'abs'
  | 'vec';

export interface LatexSlotField {
  key: string;
  label: string;
  placeholder: string;
  defaultValue?: string;
}

export interface LatexSlotTemplate {
  id: LatexSlotTemplateId;
  label: string;
  command: string;
  title: string;
  fields: LatexSlotField[];
  buildTex: (values: Record<string, string>) => string;
}

function slotOr(values: Record<string, string>, key: string, fallback: string): string {
  const v = (values[key] ?? '').trim();
  return v.length > 0 ? v : fallback;
}

export const LATEX_SLOT_TEMPLATES: LatexSlotTemplate[] = [
  {
    id: 'frac',
    label: 'a/b',
    command: 'frac',
    title: 'fraction',
    fields: [
      { key: 'num', label: 'numerator', placeholder: 'a' },
      { key: 'den', label: 'denominator', placeholder: 'b' },
    ],
    buildTex: (v) => `\\frac{${slotOr(v, 'num', '\\square')}}{${slotOr(v, 'den', '\\square')}}`,
  },
  {
    id: 'sqrt',
    label: '√x',
    command: 'sqrt',
    title: 'square root',
    fields: [{ key: 'rad', label: 'radicand', placeholder: 'x' }],
    buildTex: (v) => `\\sqrt{${slotOr(v, 'rad', '\\square')}}`,
  },
  {
    id: 'nthroot',
    label: 'ⁿ√x',
    command: 'nthroot',
    title: 'nth root',
    fields: [
      { key: 'idx', label: 'index', placeholder: 'n' },
      { key: 'rad', label: 'radicand', placeholder: 'x' },
    ],
    buildTex: (v) => `\\sqrt[${slotOr(v, 'idx', '\\square')}]{${slotOr(v, 'rad', '\\square')}}`,
  },
  {
    id: 'pow',
    label: 'xⁿ',
    command: 'pow',
    title: 'exponent / power',
    fields: [
      { key: 'base', label: 'base', placeholder: 'x' },
      { key: 'exp', label: 'power', placeholder: 'n' },
    ],
    buildTex: (v) => `${slotOr(v, 'base', '\\square')}^{${slotOr(v, 'exp', '\\square')}}`,
  },
  {
    id: 'sub',
    label: 'xᵢ',
    command: 'sub',
    title: 'subscript',
    fields: [
      { key: 'base', label: 'base', placeholder: 'x' },
      { key: 'sub', label: 'subscript', placeholder: 'i' },
    ],
    buildTex: (v) => `${slotOr(v, 'base', '\\square')}_{${slotOr(v, 'sub', '\\square')}}`,
  },
  {
    id: 'int',
    label: '∫',
    command: 'int',
    title: 'definite integral',
    fields: [
      { key: 'lower', label: 'lower', placeholder: 'a', defaultValue: 'a' },
      { key: 'upper', label: 'upper', placeholder: 'b', defaultValue: 'b' },
      { key: 'body', label: 'integrand', placeholder: 'f(x)\\,dx' },
    ],
    buildTex: (v) => {
      const lower = (v.lower ?? '').trim();
      const upper = (v.upper ?? '').trim();
      const body = (v.body ?? '').trim();
      const bounds =
        lower || upper ? `_{${lower || '\\square'}}^{${upper || '\\square'}}` : '';
      return `\\int${bounds}${body ? ` ${body}` : ''}`;
    },
  },
  {
    id: 'sum',
    label: '∑',
    command: 'sum',
    title: 'summation',
    fields: [
      { key: 'lower', label: 'from', placeholder: 'i=1', defaultValue: 'i=1' },
      { key: 'upper', label: 'to', placeholder: 'n', defaultValue: 'n' },
      { key: 'body', label: 'term', placeholder: 'a_i' },
    ],
    buildTex: (v) => {
      const lower = (v.lower ?? '').trim();
      const upper = (v.upper ?? '').trim();
      const body = (v.body ?? '').trim();
      return `\\sum_{${lower || '\\square'}}^{${upper || '\\square'}}${body ? ` ${body}` : ''}`;
    },
  },
  {
    id: 'prod',
    label: '∏',
    command: 'prod',
    title: 'product',
    fields: [
      { key: 'lower', label: 'from', placeholder: 'i=1', defaultValue: 'i=1' },
      { key: 'upper', label: 'to', placeholder: 'n', defaultValue: 'n' },
      { key: 'body', label: 'factor', placeholder: 'x_i' },
    ],
    buildTex: (v) => {
      const lower = (v.lower ?? '').trim();
      const upper = (v.upper ?? '').trim();
      const body = (v.body ?? '').trim();
      return `\\prod_{${lower || '\\square'}}^{${upper || '\\square'}}${body ? ` ${body}` : ''}`;
    },
  },
  {
    id: 'lim',
    label: 'lim',
    command: 'lim',
    title: 'limit',
    fields: [
      { key: 'var', label: 'var', placeholder: 'x', defaultValue: 'x' },
      { key: 'target', label: 'approaches', placeholder: '\\infty', defaultValue: '\\infty' },
      { key: 'body', label: 'expression', placeholder: 'f(x)' },
    ],
    buildTex: (v) => {
      const vr = slotOr(v, 'var', 'x');
      const tg = slotOr(v, 'target', '\\infty');
      const body = (v.body ?? '').trim();
      return `\\lim_{${vr} \\to ${tg}}${body ? ` ${body}` : ''}`;
    },
  },
  {
    id: 'binom',
    label: '(n k)',
    command: 'binom',
    title: 'binomial coefficient',
    fields: [
      { key: 'n', label: 'n', placeholder: 'n' },
      { key: 'k', label: 'k', placeholder: 'k' },
    ],
    buildTex: (v) => `\\binom{${slotOr(v, 'n', '\\square')}}{${slotOr(v, 'k', '\\square')}}`,
  },
  {
    id: 'pmatrix',
    label: '[2×2]',
    command: 'matrix',
    title: '2×2 matrix',
    fields: [
      { key: 'a', label: 'r1 c1', placeholder: 'a' },
      { key: 'b', label: 'r1 c2', placeholder: 'b' },
      { key: 'c', label: 'r2 c1', placeholder: 'c' },
      { key: 'd', label: 'r2 c2', placeholder: 'd' },
    ],
    buildTex: (v) =>
      `\\begin{pmatrix} ${slotOr(v, 'a', '0')} & ${slotOr(v, 'b', '0')} \\\\ ${slotOr(v, 'c', '0')} & ${slotOr(v, 'd', '0')} \\end{pmatrix}`,
  },
  {
    id: 'cases',
    label: '{cases',
    command: 'cases',
    title: 'piecewise cases',
    fields: [
      { key: 'v1', label: 'value 1', placeholder: 'x' },
      { key: 'c1', label: 'cond 1', placeholder: 'x \\ge 0' },
      { key: 'v2', label: 'value 2', placeholder: '-x' },
      { key: 'c2', label: 'cond 2', placeholder: 'x < 0' },
    ],
    buildTex: (v) =>
      `\\begin{cases} ${slotOr(v, 'v1', '\\square')} & ${slotOr(v, 'c1', '\\text{if } \\dots')} \\\\ ${slotOr(v, 'v2', '\\square')} & ${slotOr(v, 'c2', '\\text{otherwise}')} \\end{cases}`,
  },
  {
    id: 'abs',
    label: '|x|',
    command: 'abs',
    title: 'absolute value',
    fields: [{ key: 'inner', label: 'value', placeholder: 'x' }],
    buildTex: (v) => `\\left| ${slotOr(v, 'inner', '\\square')} \\right|`,
  },
  {
    id: 'vec',
    label: '→v',
    command: 'vec',
    title: 'vector',
    fields: [{ key: 'inner', label: 'symbol', placeholder: 'v' }],
    buildTex: (v) => `\\vec{${slotOr(v, 'inner', '\\square')}}`,
  },
];

export function getLatexSlotTemplate(
  id: LatexSlotTemplateId,
): LatexSlotTemplate | undefined {
  return LATEX_SLOT_TEMPLATES.find((t) => t.id === id);
}

/**
 * Extracts balanced `{...}` group starting at `openBraceIdx` in `tex`.
 */
function readBalancedGroup(
  tex: string,
  openBraceIdx: number,
  openChar = '{',
  closeChar = '}',
): { inner: string; nextIndex: number } | null {
  if (tex[openBraceIdx] !== openChar) return null;
  let depth = 0;
  for (let i = openBraceIdx; i < tex.length; i++) {
    if (tex[i] === openChar) depth++;
    else if (tex[i] === closeChar) {
      depth--;
      if (depth === 0) {
        return {
          inner: tex.slice(openBraceIdx + 1, i),
          nextIndex: i + 1,
        };
      }
    }
  }
  return null;
}

function cleanSlotPlaceholder(val: string): string {
  return val.trim() === '\\square' ? '' : val.trim();
}

export function parseLatexToSlotEditorState(
  rawTex: string,
): { templateId: LatexSlotTemplateId; values: Record<string, string> } | null {
  const tex = rawTex.trim();
  if (!tex) return null;

  if (tex.startsWith('\\frac') || tex.startsWith('\\dfrac') || tex.startsWith('\\tfrac')) {
    const firstOpen = tex.indexOf('{');
    const g1 = firstOpen !== -1 ? readBalancedGroup(tex, firstOpen) : null;
    const g2 = g1 && tex[g1.nextIndex] === '{' ? readBalancedGroup(tex, g1.nextIndex) : null;
    if (g1 && g2 && g2.nextIndex === tex.length) {
      return {
        templateId: 'frac',
        values: {
          num: cleanSlotPlaceholder(g1.inner),
          den: cleanSlotPlaceholder(g2.inner),
        },
      };
    }
  }

  if (tex.startsWith('\\binom')) {
    const firstOpen = tex.indexOf('{');
    const g1 = firstOpen !== -1 ? readBalancedGroup(tex, firstOpen) : null;
    const g2 = g1 && tex[g1.nextIndex] === '{' ? readBalancedGroup(tex, g1.nextIndex) : null;
    if (g1 && g2 && g2.nextIndex === tex.length) {
      return {
        templateId: 'binom',
        values: {
          n: cleanSlotPlaceholder(g1.inner),
          k: cleanSlotPlaceholder(g2.inner),
        },
      };
    }
  }

  if (tex.startsWith('\\sqrt[')) {
    const gIdx = readBalancedGroup(tex, '\\sqrt'.length, '[', ']');
    const gRad = gIdx && tex[gIdx.nextIndex] === '{' ? readBalancedGroup(tex, gIdx.nextIndex) : null;
    if (gIdx && gRad && gRad.nextIndex === tex.length) {
      return {
        templateId: 'nthroot',
        values: {
          idx: cleanSlotPlaceholder(gIdx.inner),
          rad: cleanSlotPlaceholder(gRad.inner),
        },
      };
    }
  }

  if (tex.startsWith('\\sqrt{')) {
    const gRad = readBalancedGroup(tex, '\\sqrt'.length);
    if (gRad && gRad.nextIndex === tex.length) {
      return {
        templateId: 'sqrt',
        values: { rad: cleanSlotPlaceholder(gRad.inner) },
      };
    }
  }

  const intMatch = tex.match(/^\\int(?:_\{([^{}]*)\})?(?:\^\{([^{}]*)\})?(?:\s+(.*))?$/);
  if (intMatch) {
    return {
      templateId: 'int',
      values: {
        lower: cleanSlotPlaceholder(intMatch[1] ?? ''),
        upper: cleanSlotPlaceholder(intMatch[2] ?? ''),
        body: (intMatch[3] ?? '').trim(),
      },
    };
  }

  const sumMatch = tex.match(/^\\sum_\{([^{}]*)\}\^\{([^{}]*)\}(?:\s+(.*))?$/);
  if (sumMatch) {
    return {
      templateId: 'sum',
      values: {
        lower: cleanSlotPlaceholder(sumMatch[1] ?? ''),
        upper: cleanSlotPlaceholder(sumMatch[2] ?? ''),
        body: (sumMatch[3] ?? '').trim(),
      },
    };
  }

  const prodMatch = tex.match(/^\\prod_\{([^{}]*)\}\^\{([^{}]*)\}(?:\s+(.*))?$/);
  if (prodMatch) {
    return {
      templateId: 'prod',
      values: {
        lower: cleanSlotPlaceholder(prodMatch[1] ?? ''),
        upper: cleanSlotPlaceholder(prodMatch[2] ?? ''),
        body: (prodMatch[3] ?? '').trim(),
      },
    };
  }

  const limMatch = tex.match(/^\\lim_\{(.+?)\s*\\to\s*(.+?)\}(?:\s+(.*))?$/);
  if (limMatch) {
    return {
      templateId: 'lim',
      values: {
        var: cleanSlotPlaceholder(limMatch[1] ?? 'x'),
        target: cleanSlotPlaceholder(limMatch[2] ?? '\\infty'),
        body: (limMatch[3] ?? '').trim(),
      },
    };
  }

  const matrixMatch = tex.match(
    /^\\begin\{pmatrix\}\s*(.*?)\s*&\s*(.*?)\s*\\\\\s*(.*?)\s*&\s*(.*?)\s*\\end\{pmatrix\}$/,
  );
  if (matrixMatch) {
    return {
      templateId: 'pmatrix',
      values: {
        a: cleanSlotPlaceholder(matrixMatch[1]),
        b: cleanSlotPlaceholder(matrixMatch[2]),
        c: cleanSlotPlaceholder(matrixMatch[3]),
        d: cleanSlotPlaceholder(matrixMatch[4]),
      },
    };
  }

  const casesMatch = tex.match(
    /^\\begin\{cases\}\s*(.*?)\s*&\s*(.*?)\s*\\\\\s*(.*?)\s*&\s*(.*?)\s*\\end\{cases\}$/,
  );
  if (casesMatch) {
    return {
      templateId: 'cases',
      values: {
        v1: cleanSlotPlaceholder(casesMatch[1]),
        c1: cleanSlotPlaceholder(casesMatch[2]),
        v2: cleanSlotPlaceholder(casesMatch[3]),
        c2: cleanSlotPlaceholder(casesMatch[4]),
      },
    };
  }

  const absMatch = tex.match(/^\\left\|\s*(.*?)\s*\\right\|$/);
  if (absMatch) {
    return {
      templateId: 'abs',
      values: { inner: cleanSlotPlaceholder(absMatch[1]) },
    };
  }

  if (tex.startsWith('\\vec{')) {
    const g = readBalancedGroup(tex, '\\vec'.length);
    if (g && g.nextIndex === tex.length) {
      return {
        templateId: 'vec',
        values: { inner: cleanSlotPlaceholder(g.inner) },
      };
    }
  }

  const powMatch = tex.match(/^([A-Za-z0-9()\\]+)\^\{([^{}]+)\}$/);
  if (powMatch) {
    return {
      templateId: 'pow',
      values: {
        base: cleanSlotPlaceholder(powMatch[1]),
        exp: cleanSlotPlaceholder(powMatch[2]),
      },
    };
  }

  const subMatch = tex.match(/^([A-Za-z0-9()\\]+)_\{([^{}]+)\}$/);
  if (subMatch) {
    return {
      templateId: 'sub',
      values: {
        base: cleanSlotPlaceholder(subMatch[1]),
        sub: cleanSlotPlaceholder(subMatch[2]),
      },
    };
  }

  return null;
}

export const LATEX_SYMBOL_GROUPS: LatexSymbolGroup[] = [
  {
    id: 'structures',
    label: 'slots',
    items: [
      { label: 'a/b', tex: '\\frac{}{}', cursorBack: 3, title: 'fraction', command: 'frac', templateId: 'frac', aliases: ['fraction', 'divide', 'over'] },
      { label: '√x', tex: '\\sqrt{}', cursorBack: 1, title: 'square root', command: 'sqrt', templateId: 'sqrt', aliases: ['root', 'radical'] },
      { label: 'ⁿ√x', tex: '\\sqrt[]{}', cursorBack: 3, title: 'nth root', command: 'nthroot', templateId: 'nthroot', aliases: ['root', 'cube'] },
      { label: 'xⁿ', tex: '^{}', cursorBack: 1, title: 'power / exponent', command: 'pow', templateId: 'pow', aliases: ['exponent', 'superscript'] },
      { label: 'xᵢ', tex: '_{}', cursorBack: 1, title: 'subscript', command: 'sub', templateId: 'sub', aliases: ['index', 'subscript'] },
      { label: '∫', tex: '\\int_{a}^{b}', title: 'definite integral', command: 'int', templateId: 'int', aliases: ['integral'] },
      { label: '∑', tex: '\\sum_{i=1}^{n}', title: 'summation', command: 'sum', templateId: 'sum', aliases: ['sigma', 'series'] },
      { label: '∏', tex: '\\prod_{i=1}^{n}', title: 'product', command: 'prod', templateId: 'prod', aliases: ['pi product'] },
      { label: 'lim', tex: '\\lim_{x \\to \\infty}', title: 'limit', command: 'lim', templateId: 'lim', aliases: ['limit'] },
      { label: '(n k)', tex: '\\binom{}{}', title: 'binomial coefficient', command: 'binom', templateId: 'binom', aliases: ['choose', 'combination'] },
      { label: '[2×2]', tex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', title: 'matrix 2x2', command: 'matrix', templateId: 'pmatrix', aliases: ['pmatrix', 'bmatrix'] },
      { label: '{cases', tex: '\\begin{cases} x & x \\ge 0 \\\\ -x & x < 0 \\end{cases}', title: 'piecewise cases', command: 'cases', templateId: 'cases', aliases: ['piecewise', 'if'] },
      { label: '|x|', tex: '\\left|  \\right|', title: 'absolute value', command: 'abs', templateId: 'abs', aliases: ['norm', 'magnitude'] },
      { label: '→v', tex: '\\vec{}', title: 'vector', command: 'vec', templateId: 'vec', aliases: ['arrow', 'vector'] },
    ],
  },
  {
    id: 'operations',
    label: 'ops',
    items: [
      { label: '+', tex: '+', title: 'addition', command: 'plus', aliases: ['add'] },
      { label: '−', tex: '-', title: 'subtraction', command: 'minus', aliases: ['subtract'] },
      { label: '±', tex: '\\pm', title: 'plus-minus', command: 'pm', aliases: ['plusminus'] },
      { label: '∓', tex: '\\mp', title: 'minus-plus', command: 'mp', aliases: ['minusplus'] },
      { label: '×', tex: '\\times', title: 'multiplication', command: 'times', aliases: ['multiply', 'cross'] },
      { label: '÷', tex: '\\div', title: 'division', command: 'div', aliases: ['divide'] },
      { label: '·', tex: '\\cdot', title: 'dot product', command: 'cdot', aliases: ['dot', 'multiply'] },
      { label: '∗', tex: '\\ast', title: 'asterisk operator', command: 'ast', aliases: ['star', 'convolution'] },
      { label: '∘', tex: '\\circ', title: 'composition / circle', command: 'circ', aliases: ['compose', 'degree'] },
      { label: '⊕', tex: '\\oplus', title: 'direct sum / xor', command: 'oplus', aliases: ['xor'] },
      { label: '⊗', tex: '\\otimes', title: 'tensor product', command: 'otimes', aliases: ['tensor'] },
      { label: '°', tex: '^{\\circ}', title: 'degrees', command: 'deg', aliases: ['degree', 'angle'] },
      { label: '!', tex: '!', title: 'factorial', command: 'factorial', aliases: ['bang'] },
      { label: 'mod', tex: '\\bmod', title: 'modulo', command: 'bmod', aliases: ['mod', 'remainder'] },
      { label: '⋯', tex: '\\cdots', title: 'centered dots', command: 'cdots', aliases: ['dots', 'ellipsis'] },
    ],
  },
  {
    id: 'relations',
    label: 'relations',
    items: [
      { label: '=', tex: '=', title: 'equals', command: 'eq', aliases: ['equals'] },
      { label: '≠', tex: '\\neq', title: 'not equal', command: 'neq', aliases: ['ne', 'notequal'] },
      { label: '≈', tex: '\\approx', title: 'approximately equal', command: 'approx', aliases: ['about', 'roughly'] },
      { label: '≡', tex: '\\equiv', title: 'equivalent / congruent', command: 'equiv', aliases: ['congruent'] },
      { label: '≅', tex: '\\cong', title: 'isomorphic / congruent', command: 'cong', aliases: ['isomorphic'] },
      { label: '∼', tex: '\\sim', title: 'similar / distributed as', command: 'sim', aliases: ['tilde'] },
      { label: '∝', tex: '\\propto', title: 'proportional to', command: 'propto', aliases: ['proportional'] },
      { label: '<', tex: '<', title: 'less than', command: 'lt', aliases: ['less'] },
      { label: '>', tex: '>', title: 'greater than', command: 'gt', aliases: ['greater'] },
      { label: '≤', tex: '\\le', title: 'less than or equal', command: 'le', aliases: ['leq', 'lessequal'] },
      { label: '≥', tex: '\\ge', title: 'greater than or equal', command: 'ge', aliases: ['geq', 'greaterequal'] },
      { label: '≪', tex: '\\ll', title: 'much less than', command: 'll', aliases: ['muchless'] },
      { label: '≫', tex: '\\gg', title: 'much greater than', command: 'gg', aliases: ['muchgreater'] },
      { label: '⊥', tex: '\\perp', title: 'perpendicular', command: 'perp', aliases: ['orthogonal'] },
      { label: '∥', tex: '\\parallel', title: 'parallel', command: 'parallel', aliases: ['parallel'] },
    ],
  },
  {
    id: 'calculus',
    label: 'calculus',
    items: [
      { label: '∬', tex: '\\iint', title: 'double integral', command: 'iint', aliases: ['doubleintegral'] },
      { label: '∭', tex: '\\iiint', title: 'triple integral', command: 'iiint', aliases: ['tripleintegral'] },
      { label: '∮', tex: '\\oint', title: 'contour integral', command: 'oint', aliases: ['loopintegral'] },
      { label: '∂', tex: '\\partial', title: 'partial derivative', command: 'partial', aliases: ['del', 'derivative'] },
      { label: '∇', tex: '\\nabla', title: 'nabla / gradient', command: 'nabla', aliases: ['grad', 'gradient', 'divergence'] },
      { label: '∞', tex: '\\infty', title: 'infinity', command: 'infty', aliases: ['infinity', 'inf'] },
      { label: 'dx', tex: '\\,\\mathrm{d}x', title: 'differential dx', command: 'dx', aliases: ['differential'] },
      { label: '′', tex: "'", title: 'prime derivative', command: 'prime', aliases: ['derivative'] },
      { label: 'Δ', tex: '\\Delta', title: 'change / delta', command: 'Delta', aliases: ['change'] },
      { label: 'ℓ', tex: '\\ell', title: 'script ell', command: 'ell', aliases: ['length'] },
      { label: 'ℏ', tex: '\\hbar', title: 'reduced Planck constant', command: 'hbar', aliases: ['planck'] },
      { label: 'ℵ', tex: '\\aleph', title: 'aleph cardinal', command: 'aleph', aliases: ['cardinal'] },
      { label: 'ℜ', tex: '\\Re', title: 'real part', command: 'Re', aliases: ['real'] },
      { label: 'ℑ', tex: '\\Im', title: 'imaginary part', command: 'Im', aliases: ['imaginary'] },
      { label: '∠', tex: '\\angle', title: 'angle', command: 'angle', aliases: ['geometry'] },
    ],
  },
  {
    id: 'sets',
    label: 'sets & logic',
    items: [
      { label: '∈', tex: '\\in', title: 'element of', command: 'in', aliases: ['member', 'element'] },
      { label: '∉', tex: '\\notin', title: 'not an element of', command: 'notin', aliases: ['notmember'] },
      { label: '⊂', tex: '\\subset', title: 'proper subset', command: 'subset', aliases: ['contained'] },
      { label: '⊆', tex: '\\subseteq', title: 'subset or equal', command: 'subseteq', aliases: ['subset'] },
      { label: '⊃', tex: '\\supset', title: 'superset', command: 'supset', aliases: ['contains'] },
      { label: '∪', tex: '\\cup', title: 'union', command: 'cup', aliases: ['union', 'or'] },
      { label: '∩', tex: '\\cap', title: 'intersection', command: 'cap', aliases: ['intersect', 'and'] },
      { label: '∅', tex: '\\emptyset', title: 'empty set', command: 'emptyset', aliases: ['empty', 'nullset'] },
      { label: '∀', tex: '\\forall', title: 'for all', command: 'forall', aliases: ['all', 'universal'] },
      { label: '∃', tex: '\\exists', title: 'there exists', command: 'exists', aliases: ['existential'] },
      { label: '¬', tex: '\\neg', title: 'logical negation', command: 'neg', aliases: ['not'] },
      { label: '∧', tex: '\\land', title: 'logical and', command: 'land', aliases: ['and'] },
      { label: '∨', tex: '\\lor', title: 'logical or', command: 'lor', aliases: ['or'] },
      { label: '∴', tex: '\\therefore', title: 'therefore', command: 'therefore', aliases: ['hence'] },
      { label: '∵', tex: '\\because', title: 'because', command: 'because', aliases: ['since'] },
      { label: 'ℝ', tex: '\\mathbb{R}', title: 'real numbers', command: 'R', aliases: ['reals', 'mathbbR'] },
      { label: 'ℕ', tex: '\\mathbb{N}', title: 'natural numbers', command: 'N', aliases: ['naturals', 'mathbbN'] },
      { label: 'ℤ', tex: '\\mathbb{Z}', title: 'integers', command: 'Z', aliases: ['integers', 'mathbbZ'] },
      { label: 'ℚ', tex: '\\mathbb{Q}', title: 'rational numbers', command: 'Q', aliases: ['rationals', 'mathbbQ'] },
      { label: 'ℂ', tex: '\\mathbb{C}', title: 'complex numbers', command: 'C', aliases: ['complex', 'mathbbC'] },
    ],
  },
  {
    id: 'arrows',
    label: 'arrows',
    items: [
      { label: '→', tex: '\\to', title: 'maps to / right arrow', command: 'to', aliases: ['rightarrow', 'arrow'] },
      { label: '←', tex: '\\leftarrow', title: 'left arrow', command: 'leftarrow', aliases: ['gets'] },
      { label: '↔', tex: '\\leftrightarrow', title: 'bidirectional arrow', command: 'leftrightarrow', aliases: ['both'] },
      { label: '⇒', tex: '\\implies', title: 'implies', command: 'implies', aliases: ['Rightarrow'] },
      { label: '⇐', tex: '\\Leftarrow', title: 'implied by', command: 'Leftarrow', aliases: ['implied'] },
      { label: '⇔', tex: '\\iff', title: 'if and only if', command: 'iff', aliases: ['Leftrightarrow', 'equiv'] },
      { label: '↦', tex: '\\mapsto', title: 'maps to element', command: 'mapsto', aliases: ['function'] },
      { label: '↑', tex: '\\uparrow', title: 'up arrow', command: 'uparrow', aliases: ['up'] },
      { label: '↓', tex: '\\downarrow', title: 'down arrow', command: 'downarrow', aliases: ['down'] },
      { label: '↗', tex: '\\nearrow', title: 'northeast arrow', command: 'nearrow', aliases: ['increase'] },
    ],
  },
  {
    id: 'greek',
    label: 'greek',
    items: [
      { label: 'α', tex: '\\alpha', title: 'alpha', command: 'alpha' },
      { label: 'β', tex: '\\beta', title: 'beta', command: 'beta' },
      { label: 'γ', tex: '\\gamma', title: 'gamma', command: 'gamma' },
      { label: 'δ', tex: '\\delta', title: 'delta', command: 'delta' },
      { label: 'ε', tex: '\\varepsilon', title: 'epsilon', command: 'epsilon', aliases: ['varepsilon'] },
      { label: 'ζ', tex: '\\zeta', title: 'zeta', command: 'zeta' },
      { label: 'η', tex: '\\eta', title: 'eta', command: 'eta' },
      { label: 'θ', tex: '\\theta', title: 'theta', command: 'theta' },
      { label: 'λ', tex: '\\lambda', title: 'lambda', command: 'lambda' },
      { label: 'μ', tex: '\\mu', title: 'mu', command: 'mu' },
      { label: 'ν', tex: '\\nu', title: 'nu', command: 'nu' },
      { label: 'ξ', tex: '\\xi', title: 'xi', command: 'xi' },
      { label: 'π', tex: '\\pi', title: 'pi', command: 'pi' },
      { label: 'ρ', tex: '\\rho', title: 'rho', command: 'rho' },
      { label: 'σ', tex: '\\sigma', title: 'sigma', command: 'sigma' },
      { label: 'τ', tex: '\\tau', title: 'tau', command: 'tau' },
      { label: 'φ', tex: '\\varphi', title: 'phi', command: 'phi', aliases: ['varphi'] },
      { label: 'χ', tex: '\\chi', title: 'chi', command: 'chi' },
      { label: 'ψ', tex: '\\psi', title: 'psi', command: 'psi' },
      { label: 'ω', tex: '\\omega', title: 'omega', command: 'omega' },
      { label: 'Γ', tex: '\\Gamma', title: 'Gamma', command: 'Gamma' },
      { label: 'Θ', tex: '\\Theta', title: 'Theta', command: 'Theta' },
      { label: 'Λ', tex: '\\Lambda', title: 'Lambda', command: 'Lambda' },
      { label: 'Σ', tex: '\\Sigma', title: 'Sigma', command: 'Sigma' },
      { label: 'Ω', tex: '\\Omega', title: 'Omega', command: 'Omega' },
    ],
  },
  {
    id: 'funcs',
    label: 'funcs & accents',
    items: [
      { label: 'sin', tex: '\\sin', title: 'sine', command: 'sin' },
      { label: 'cos', tex: '\\cos', title: 'cosine', command: 'cos' },
      { label: 'tan', tex: '\\tan', title: 'tangent', command: 'tan' },
      { label: 'ln', tex: '\\ln', title: 'natural logarithm', command: 'ln', aliases: ['log'] },
      { label: 'log', tex: '\\log', title: 'logarithm', command: 'log' },
      { label: 'exp', tex: '\\exp', title: 'exponential', command: 'exp' },
      { label: 'det', tex: '\\det', title: 'determinant', command: 'det' },
      { label: 'max', tex: '\\max', title: 'maximum', command: 'max' },
      { label: 'min', tex: '\\min', title: 'minimum', command: 'min' },
      { label: 'sup', tex: '\\sup', title: 'supremum', command: 'sup' },
      { label: 'inf', tex: '\\inf', title: 'infimum', command: 'inf' },
      { label: 'x̂', tex: '\\hat{}', cursorBack: 1, title: 'hat accent', command: 'hat' },
      { label: 'x̄', tex: '\\bar{}', cursorBack: 1, title: 'bar / mean accent', command: 'bar', aliases: ['mean', 'overline'] },
      { label: 'ẋ', tex: '\\dot{}', cursorBack: 1, title: 'time derivative dot', command: 'dot' },
      { label: 'text', tex: '\\text{}', cursorBack: 1, title: 'plain text inside math', command: 'text' },
    ],
  },
];

export const LATEX_COMMANDS: LatexCommandEntry[] = LATEX_SYMBOL_GROUPS.flatMap((group) =>
  group.items
    .filter((item): item is LatexSymbolItem & { command: string } => Boolean(item.command))
    .map((item) => ({
      command: item.command,
      tex: item.tex,
      label: item.label,
      title: item.title,
      category: group.label,
      aliases: item.aliases ?? [],
      templateId: item.templateId,
    })),
);

export interface LatexCommandMatch {
  start: number;
  prefix: '/' | '\\';
  query: string;
}

/**
 * Detects an active `/command` or `\command` LaTeX trigger right before the caret,
 * e.g. `/times`, `\times`, `/frac`, `\alpha`.
 * Ignores URLs (`https://...`), note commands like `/image`, and fractions (`2/4`).
 */
export function findLatexCommandMatch(
  beforeCursor: string,
): LatexCommandMatch | null {
  if (!beforeCursor) return null;
  const match = beforeCursor.match(/(^|[\s($=+*-])([/\\])([A-Za-z][A-Za-z0-9]{0,20})$/);
  if (!match) return null;
  const prefix = match[2] as '/' | '\\';
  const query = match[3];
  if (prefix === '/' && query.toLowerCase() === 'image') return null;
  const start = beforeCursor.length - prefix.length - query.length;
  // Never match inside URL protocol (`http://` / `https://`)
  if (start > 0 && beforeCursor.slice(Math.max(0, start - 6), start).includes(':')) {
    return null;
  }
  return { start, prefix, query };
}

export function searchLatexCommands(
  query: string,
  limit = 8,
): LatexCommandEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return LATEX_COMMANDS.slice(0, limit);

  const scored: Array<{ entry: LatexCommandEntry; score: number }> = [];
  for (const entry of LATEX_COMMANDS) {
    const cmd = entry.command.toLowerCase();
    const title = entry.title.toLowerCase();
    const aliases = entry.aliases.map((a) => a.toLowerCase());
    let score = -1;

    if (cmd === q) score = 1000;
    else if (cmd.startsWith(q)) score = 700 - (cmd.length - q.length);
    else if (aliases.some((a) => a === q)) score = 600;
    else if (aliases.some((a) => a.startsWith(q))) score = 450;
    else if (cmd.includes(q)) score = 320;
    else if (title.includes(q) || aliases.some((a) => a.includes(q))) score = 200;

    if (score >= 0) {
      scored.push({ entry, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.entry.command.localeCompare(b.entry.command))
    .slice(0, limit)
    .map((s) => s.entry);
}

const PROSE_SLASH_PAIRS = new Set([
  'and/or',
  'or/and',
  'yes/no',
  'true/false',
  'on/off',
  'in/out',
  'his/her',
  'he/she',
  'him/her',
  'either/or',
  'neither/nor',
  'pros/cons',
  'w/o',
  'c/o',
  'n/a',
  'i/o',
  'a/c',
  'b/c',
  'w/e',
]);

export interface AutoFractionMatch {
  start: number;
  end: number;
  numerator: string;
  denominator: string;
  delimiter: string;
  tex: string;
}

/**
 * Detects a simple typed fraction right before a terminating delimiter (e.g. `2/4 ` or `x/2 `)
 * while safely ignoring URLs, multi-slash dates (`11/26/2026`), and English pairs (`yes/no`, `and/or`).
 */
export function detectAutoFractionAtCaret(
  beforeCaret: string,
): AutoFractionMatch | null {
  if (!beforeCaret) return null;
  const match = beforeCaret.match(
    /(^|[\s(=+*\-])([A-Za-z0-9()+.^-]{1,18})\/([A-Za-z0-9()+.^-]{1,18})([ \u00A0,;:=+])$/,
  );
  if (!match) return null;

  const lead = match[1];
  const numerator = match[2];
  const denominator = match[3];
  const delimiter = match[4];

  const exprStart =
    beforeCaret.length -
    (numerator.length + 1 + denominator.length + delimiter.length);

  // Never fire inside URLs or dates like 11/26/2026
  const prefixBeforeExpr = beforeCaret.slice(0, exprStart);
  if (/(?:https?:\/|neuron-img:\/|[A-Za-z0-9]\/)$/i.test(prefixBeforeExpr)) {
    return null;
  }
  if (lead === '-' && /^\d+$/.test(numerator) && /^\d+$/.test(denominator)) {
    // Allow negative numbers/dates check: if preceded by `2026-11/26`, skip
    if (/\d-$/.test(beforeCaret.slice(0, exprStart))) return null;
  }

  const pairLower = `${numerator}/${denominator}`.toLowerCase();
  if (PROSE_SLASH_PAIRS.has(pairLower)) return null;

  const hasDigit = /\d/.test(numerator) || /\d/.test(denominator);
  const hasMathParens = /[()^+]/.test(numerator) || /[()^+]/.test(denominator);
  const bothSingleLetters =
    /^[A-Za-z]$/.test(numerator) && /^[A-Za-z]$/.test(denominator);

  // Require clear math signal (numbers, math symbols, or single-letter math variables like a/b, x/y)
  if (!hasDigit && !hasMathParens && !bothSingleLetters) {
    return null;
  }

  return {
    start: exprStart,
    end: exprStart + numerator.length + 1 + denominator.length,
    numerator,
    denominator,
    delimiter,
    tex: `\\frac{${numerator}}{${denominator}}`,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderLatexToHtml(
  tex: string,
  displayMode = false,
): LatexRenderResult {
  const clean = tex.trim();
  if (!clean) {
    return { html: '', ok: false };
  }
  try {
    const html = katex.renderToString(clean, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'html',
    });
    return { html, ok: true };
  } catch {
    return { html: `<code>${escapeHtml(clean)}</code>`, ok: false };
  }
}

export function formatLatexMarkdown(tex: string, displayMode = false): string {
  const clean = tex.replace(/\r?\n/g, ' ').trim();
  if (!clean) return '';
  return displayMode ? `$$${clean}$$` : `$${clean}$`;
}

const SYMBOL_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)'],
  [/\\sqrt\{([^{}]+)\}/g, '√($1)'],
  [/\\times\b/g, '×'],
  [/\\div\b/g, '÷'],
  [/\\cdot\b/g, '·'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\neq\b|\\ne\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\leq?\b/g, '≤'],
  [/\\geq?\b/g, '≥'],
  [/\\to\b|\\rightarrow\b/g, '→'],
  [/\\implies\b/g, '⇒'],
  [/\\iff\b/g, '⇔'],
  [/\\infty\b/g, '∞'],
  [/\\partial\b/g, '∂'],
  [/\\nabla\b/g, '∇'],
  [/\\sum\b/g, '∑'],
  [/\\prod\b/g, '∏'],
  [/\\int\b/g, '∫'],
  [/\\forall\b/g, '∀'],
  [/\\exists\b/g, '∃'],
  [/\\in\b/g, '∈'],
  [/\\notin\b/g, '∉'],
  [/\\pi\b/g, 'π'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\theta\b/g, 'θ'],
  [/\\lambda\b/g, 'λ'],
  [/\\mu\b/g, 'μ'],
  [/\\sigma\b/g, 'σ'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\omega\b/g, 'ω'],
  [/\\Omega\b/g, 'Ω'],
];

export function stripLatexForPlainDisplay(tex: string): string {
  let out = tex.trim();
  for (let pass = 0; pass < 2; pass++) {
    for (const [pattern, replacement] of SYMBOL_REPLACEMENTS) {
      out = out.replace(pattern, replacement);
    }
  }
  return out
    .replace(/\\(?:left|right|text|mathrm|mathbf)\b/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
