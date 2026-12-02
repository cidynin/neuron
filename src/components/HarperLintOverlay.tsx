import { useLayoutEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { NeuronLintIssue } from '../utils/harperEngine';
import { findVisibleTextRangeInDom } from '../utils/wysiwygMarkdown';

interface UnderlineSegment {
  key: string;
  issueId: string;
  severity: 'spelling' | 'grammar';
  word: string;
  path: string;
  strokeWidth: number;
}

interface HarperLintOverlayProps {
  editableEl: HTMLDivElement | null;
  wrapperEl: HTMLDivElement | null;
  issues: NeuronLintIssue[];
  bodyText: string;
  layoutSignature: string;
}

function buildRoundedWavePath(
  x1: number,
  x2: number,
  y: number,
  amplitude: number,
  halfWave: number,
): string {
  const width = Math.max(4, x2 - x1);
  const steps = Math.max(2, Math.round(width / halfWave));
  const stepWidth = width / steps;
  let d = `M ${x1.toFixed(1)} ${y.toFixed(1)}`;
  for (let i = 0; i < steps; i++) {
    const sx = x1 + i * stepWidth;
    const ex = sx + stepWidth;
    const cx = (sx + ex) / 2;
    const cy = i % 2 === 0 ? y - amplitude : y + amplitude;
    d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

function mergeLineRects(
  rawRects: DOMRect[],
  wrapperRect: DOMRect,
): Array<{ left: number; right: number; bottom: number; height: number }> {
  const valid = rawRects
    .filter((r) => r.width > 1 && r.height > 0)
    .map((r) => ({
      left: r.left - wrapperRect.left,
      right: r.right - wrapperRect.left,
      bottom: r.bottom - wrapperRect.top,
      height: r.height,
    }));

  if (valid.length === 0) return [];
  const merged: Array<{ left: number; right: number; bottom: number; height: number }> = [];
  for (const rect of valid) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(prev.bottom - rect.bottom) < 5) {
      prev.left = Math.min(prev.left, rect.left);
      prev.right = Math.max(prev.right, rect.right);
      prev.bottom = Math.max(prev.bottom, rect.bottom);
      prev.height = Math.max(prev.height, rect.height);
    } else {
      merged.push({ ...rect });
    }
  }
  return merged;
}

export function HarperLintOverlay({
  editableEl,
  wrapperEl,
  issues,
  bodyText,
  layoutSignature,
}: HarperLintOverlayProps) {
  const [segments, setSegments] = useState<UnderlineSegment[]>([]);

  useLayoutEffect(() => {
    if (!editableEl || !wrapperEl || issues.length === 0) {
      setSegments([]);
      return;
    }

    const compute = () => {
      const wrapperRect = wrapperEl.getBoundingClientRect();
      if (wrapperRect.width <= 0) return;

      const next: UnderlineSegment[] = [];
      const seenKeyCounts = new Map<string, number>();

      for (const issue of issues) {
        const range = findVisibleTextRangeInDom(editableEl, issue.start, issue.end);
        if (!range) continue;
        const clientRects = Array.from(range.getClientRects());
        const merged = mergeLineRects(clientRects, wrapperRect);
        const baseKey = `${issue.severity}-${issue.ruleKey ?? 'rule'}-${issue.word}`;
        const occ = seenKeyCounts.get(baseKey) ?? 0;
        seenKeyCounts.set(baseKey, occ + 1);

        merged.forEach((box, fragIdx) => {
          const strokeWidth = Math.max(1.75, Math.min(2.6, box.height * 0.068));
          const amplitude = Math.max(1.2, Math.min(2.1, box.height * 0.055));
          const halfWave = Math.max(3.2, Math.min(4.8, box.height * 0.14));
          const y = box.bottom - Math.max(0.5, box.height * 0.04);
          const inset = strokeWidth * 0.45;
          const x1 = box.left + inset;
          const x2 = Math.max(x1 + 3, box.right - inset);
          next.push({
            key: `${baseKey}-${occ}-${fragIdx}`,
            issueId: issue.id,
            severity: issue.severity,
            word: issue.word,
            path: buildRoundedWavePath(x1, x2, y, amplitude, halfWave),
            strokeWidth,
          });
        });
      }

      setSegments(next);
    };

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(wrapperEl);
    return () => ro.disconnect();
  }, [editableEl, wrapperEl, issues, bodyText, layoutSignature]);

  if (segments.length === 0 && issues.length === 0) {
    return null;
  }

  return (
    <svg
      aria-hidden="true"
      data-testid="harper-underline-layer"
      className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible"
    >
      <AnimatePresence initial={true}>
        {segments.map((seg) => {
          const strokeColor =
            seg.severity === 'grammar'
              ? 'color-mix(in srgb, #f59e0b 84%, var(--neuron-accent) 16%)'
              : 'var(--neuron-accent)';
          return (
            <motion.path
              key={seg.key}
              data-testid="harper-underline"
              data-issue-severity={seg.severity}
              data-issue-word={seg.word}
              d={seg.path}
              fill="none"
              stroke={strokeColor}
              strokeWidth={seg.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ opacity: 0, pathLength: 0.12 }}
              animate={{ opacity: 0.94, pathLength: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15, ease: 'easeOut' } }}
              transition={{
                pathLength: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                opacity: { duration: 0.16, ease: 'easeOut' },
              }}
            />
          );
        })}
      </AnimatePresence>
    </svg>
  );
}
