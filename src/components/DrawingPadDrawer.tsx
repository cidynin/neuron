import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Delete,
  Eraser,
  Hand,
  MousePointer,
  PenTool,
  RotateCcw,
  Space,
  X,
} from 'lucide-react';
import {
  recognizeHandwritingStrokes,
  type RecognitionMode,
  type Stroke,
  type StrokePoint,
} from '../utils/handwritingRecognizer';
import { formatLatexMarkdown, renderLatexToHtml } from '../utils/latex';

interface DrawingPadDrawerProps {
  isOpen: boolean;
  onInsert: (text: string, options?: { closeAfter?: boolean }) => void;
  onBackspaceNote: () => void;
  onClose: () => void;
}

type InputDeviceKind = 'mouse' | 'finger' | 'stylus';

function resolveDeviceKind(pointerType: string): InputDeviceKind {
  if (pointerType === 'touch') return 'finger';
  if (pointerType === 'pen') return 'stylus';
  return 'mouse';
}

export function DrawingPadDrawer({
  isOpen,
  onInsert,
  onBackspaceNote,
  onClose,
}: DrawingPadDrawerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const [strokesVersion, setStrokesVersion] = useState(0);
  const [hasActiveStroke, setHasActiveStroke] = useState(false);
  const [mode, setMode] = useState<RecognitionMode>('auto');
  const [insertAsLatex, setInsertAsLatex] = useState(false);
  const [activeDevice, setActiveDevice] = useState<InputDeviceKind>('mouse');
  const [symbolOverrides, setSymbolOverrides] = useState<
    Record<number, { symbol: string; latex: string }>
  >({});

  const recognition = useMemo(() => {
    void strokesVersion;
    return recognizeHandwritingStrokes(strokesRef.current, mode);
  }, [mode, strokesVersion]);

  const resolvedOutput = useMemo(() => {
    if (recognition.clusters.length === 0) {
      return { text: '', latex: '' };
    }
    let text = '';
    let latex = '';
    const widths = recognition.clusters
      .map((c) => Math.max(18, c.bbox.maxX - c.bbox.minX))
      .sort((a, b) => a - b);
    const medianWidth = widths[Math.floor(widths.length / 2)] || 36;
    const spaceThreshold = Math.max(32, medianWidth * 0.85);

    recognition.clusters.forEach((cluster, idx) => {
      const ov = symbolOverrides[idx];
      const sym = ov ? ov.symbol : cluster.best.symbol;
      const tex = ov ? ov.latex : cluster.best.latex;
      if (idx > 0) {
        const prev = recognition.clusters[idx - 1];
        const gap = cluster.bbox.minX - prev.bbox.maxX;
        if (gap > spaceThreshold) {
          text += ' ';
          latex += ' ';
        } else if (
          latex.length > 0 &&
          /\\[a-zA-Z]+$/.test(latex) &&
          /^[a-zA-Z0-9]/.test(tex)
        ) {
          latex += ' ';
        }
      }
      text += sym;
      latex += tex;
    });

    return { text, latex: latex.trim() };
  }, [recognition.clusters, symbolOverrides]);

  const latexPreviewHtml = useMemo(() => {
    if (!insertAsLatex || !resolvedOutput.latex) return '';
    return renderLatexToHtml(resolvedOutput.latex, false).html;
  }, [insertAsLatex, resolvedOutput.latex]);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    if (cssWidth === 0 || cssHeight === 0) return;

    const targetW = Math.round(cssWidth * dpr);
    const targetH = Math.round(cssHeight * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const styles = getComputedStyle(document.documentElement);
    const strokeColor = styles.getPropertyValue('--neuron-text').trim() || '#ffffff';
    const guideColor = styles.getPropertyValue('--neuron-border').trim() || '#2c2c32';

    // Subtle baseline & midline handwriting guides
    ctx.save();
    ctx.strokeStyle = guideColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(16, cssHeight * 0.5);
    ctx.lineTo(cssWidth - 16, cssHeight * 0.5);
    ctx.moveTo(16, cssHeight * 0.78);
    ctx.lineTo(cssWidth - 16, cssHeight * 0.78);
    ctx.stroke();
    ctx.restore();

    const allStrokes = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;

    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = strokeColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of allStrokes) {
      if (stroke.length === 0) continue;
      if (stroke.length === 1) {
        const p = stroke[0];
        const r = Math.max(1.8, (p.pressure && p.pressure > 0 ? p.pressure : 0.5) * 3.4);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      for (let i = 1; i < stroke.length; i++) {
        const p0 = stroke[i - 1];
        const p1 = stroke[i];
        const pressure = p1.pressure && p1.pressure > 0 && p1.pressure <= 1 ? p1.pressure : 0.55;
        ctx.lineWidth = Math.max(2.2, Math.min(5.2, 2.2 + pressure * 2.6));
        ctx.beginPath();
        if (i === 1) {
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
        } else {
          const prev = stroke[i - 2];
          const mid0x = (prev.x + p0.x) / 2;
          const mid0y = (prev.y + p0.y) / 2;
          const mid1x = (p0.x + p1.x) / 2;
          const mid1y = (p0.y + p1.y) / 2;
          ctx.moveTo(mid0x, mid0y);
          ctx.quadraticCurveTo(p0.x, p0.y, mid1x, mid1y);
        }
        ctx.stroke();
      }
      const last = stroke[stroke.length - 1];
      const prev = stroke[stroke.length - 2];
      ctx.beginPath();
      ctx.moveTo((prev.x + last.x) / 2, (prev.y + last.y) / 2);
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }

    ctx.restore();
  }, []);

  useEffect(() => {
    if (!isOpen) {
      strokesRef.current = [];
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      setHasActiveStroke(false);
      setSymbolOverrides({});
      setStrokesVersion(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => redrawCanvas());
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, redrawCanvas, strokesVersion]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => redrawCanvas());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [isOpen, redrawCanvas]);

  const handleClear = useCallback(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setHasActiveStroke(false);
    setSymbolOverrides({});
    setStrokesVersion((v) => v + 1);
    window.requestAnimationFrame(() => redrawCanvas());
  }, [redrawCanvas]);

  const handleUndo = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setSymbolOverrides({});
    setStrokesVersion((v) => v + 1);
    window.requestAnimationFrame(() => redrawCanvas());
  }, [redrawCanvas]);

  const handleCommitInsert = useCallback(
    (closeAfter = false) => {
      if (!resolvedOutput.text) return;
      const payload = insertAsLatex
        ? formatLatexMarkdown(resolvedOutput.latex || resolvedOutput.text, false)
        : resolvedOutput.text;
      if (!payload) return;
      onInsert(payload, { closeAfter });
      handleClear();
    },
    [handleClear, insertAsLatex, onInsert, resolvedOutput.latex, resolvedOutput.text],
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if (e.key === 'Enter' && resolvedOutput.text) {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleCommitInsert(e.shiftKey);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleCommitInsert, isOpen, onClose, resolvedOutput.text]);

  const extractCanvasPoints = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint[] => {
    const canvas = canvasRef.current;
    if (!canvas) return [];
    const rect = canvas.getBoundingClientRect();
    const native = e.nativeEvent as PointerEvent & {
      getCoalescedEvents?: () => PointerEvent[];
    };
    const rawEvents =
      typeof native.getCoalescedEvents === 'function'
        ? native.getCoalescedEvents()
        : [native];
    const events = rawEvents.length > 0 ? rawEvents : [native];
    return events.map((ev) => ({
      x: Math.max(0, Math.min(rect.width, ev.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, ev.clientY - rect.top)),
      pressure: ev.pointerType === 'pen' ? ev.pressure || 0.5 : 0.55,
      t: ev.timeStamp,
    }));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    setActiveDevice(resolveDeviceKind(e.pointerType));

    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture misses
    }
    activePointerIdRef.current = e.pointerId;
    const pts = extractCanvasPoints(e);
    activeStrokeRef.current = pts;
    setHasActiveStroke(true);
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
      return;
    }
    e.preventDefault();
    setActiveDevice(resolveDeviceKind(e.pointerType));
    const pts = extractCanvasPoints(e);
    for (const pt of pts) {
      const prev = activeStrokeRef.current[activeStrokeRef.current.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.5) {
        activeStrokeRef.current.push(pt);
      }
    }
    redrawCanvas();
  };

  const finishPointerStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
      return;
    }
    e.preventDefault();
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setHasActiveStroke(false);
    if (finished.length > 0) {
      strokesRef.current = [...strokesRef.current, finished];
      setSymbolOverrides({});
      setStrokesVersion((v) => v + 1);
    }
    redrawCanvas();
  };

  const lastCluster = recognition.clusters[recognition.clusters.length - 1] ?? null;
  const lastClusterIdx = recognition.clusters.length - 1;

  const DeviceIcon =
    activeDevice === 'stylus'
      ? PenTool
      : activeDevice === 'finger'
        ? Hand
        : MousePointer;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.section
          role="dialog"
          aria-modal="false"
          aria-label="Handwriting drawing pad"
          data-testid="drawing-pad-drawer"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-3xl px-3 pb-3 sm:px-6 sm:pb-4"
        >
          <div
            className="flex flex-col gap-2.5 rounded-2xl border p-3 shadow-2xl backdrop-blur-md"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 95%, #0a0a0c 5%)',
              borderColor: 'var(--neuron-border)',
              color: 'var(--neuron-text)',
            }}
          >
            {/* Top Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="drawing-pad-device"
                  className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                    backgroundColor: 'var(--neuron-bg)',
                  }}
                >
                  <DeviceIcon className="h-3 w-3" style={{ color: 'var(--neuron-accent)' }} aria-hidden="true" />
                  <span>{activeDevice}</span>
                </span>

                <div
                  className="inline-flex items-center gap-1 rounded-md border p-0.5"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    backgroundColor: 'var(--neuron-bg)',
                  }}
                  role="group"
                  aria-label="Recognition mode"
                >
                  {(['auto', 'math', 'text'] as const).map((m) => {
                    const active = mode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        data-testid={`drawing-pad-mode-${m}`}
                        onClick={() => {
                          setMode(m);
                          if (m === 'math') setInsertAsLatex(true);
                          if (m === 'text') setInsertAsLatex(false);
                        }}
                        className="cursor-pointer rounded px-2 py-0.5 text-[11px] transition-colors"
                        style={{
                          backgroundColor: active
                            ? 'color-mix(in srgb, var(--neuron-accent) 20%, transparent)'
                            : 'transparent',
                          color: active ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                        }}
                      >
                        {m === 'text' ? 'abc' : m}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-pressed={insertAsLatex}
                  data-testid="drawing-pad-latex-toggle"
                  onClick={() => setInsertAsLatex((v) => !v)}
                  className="cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
                  style={{
                    borderColor: insertAsLatex ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                    backgroundColor: insertAsLatex
                      ? 'color-mix(in srgb, var(--neuron-accent) 16%, transparent)'
                      : 'transparent',
                    color: insertAsLatex ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                  }}
                  title="Insert recognized expression as KaTeX LaTeX"
                >
                  {insertAsLatex ? '$latex$ on' : '$latex$ off'}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onInsert(' ', { closeAfter: false })}
                  title="Insert space in note"
                  data-testid="drawing-pad-space"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:text-[var(--neuron-text)]"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <Space className="h-3 w-3" aria-hidden="true" />
                  <span>space</span>
                </button>

                <button
                  type="button"
                  onClick={onBackspaceNote}
                  title="Backspace in note"
                  data-testid="drawing-pad-backspace"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:text-[var(--neuron-text)]"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <Delete className="h-3 w-3" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={strokesVersion === 0 || strokesRef.current.length === 0}
                  title="Undo last stroke"
                  data-testid="drawing-pad-undo"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors disabled:cursor-default disabled:opacity-40 hover:text-[var(--neuron-text)]"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  disabled={strokesRef.current.length === 0 && !hasActiveStroke}
                  title="Clear pad"
                  data-testid="drawing-pad-clear"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors disabled:cursor-default disabled:opacity-40 hover:text-[var(--neuron-text)]"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <Eraser className="h-3 w-3" aria-hidden="true" />
                  <span>clear</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close drawing pad"
                  title="Close (Esc)"
                  data-testid="drawing-pad-close"
                  className="inline-flex cursor-pointer items-center justify-center rounded-md border p-1 transition-colors hover:text-[var(--neuron-text)]"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    color: 'var(--neuron-muted)',
                  }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Drawing Canvas */}
            <div
              className="relative h-40 w-full overflow-hidden rounded-xl border sm:h-44"
              style={{
                borderColor: 'var(--neuron-border)',
                backgroundColor: 'var(--neuron-bg)',
              }}
            >
              {strokesRef.current.length === 0 && !hasActiveStroke && (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs select-none"
                  style={{ color: 'var(--neuron-muted)', opacity: 0.65 }}
                >
                  draw letters, numbers, or math symbols with mouse, finger, or stylus
                </div>
              )}
              <canvas
                ref={canvasRef}
                data-testid="drawing-pad-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishPointerStroke}
                onPointerCancel={finishPointerStroke}
                className="h-full w-full cursor-crosshair select-none"
                style={{ touchAction: 'none' }}
              />
            </div>

            {/* Recognized Output & Candidate Chips */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <div
                  data-testid="drawing-pad-preview"
                  className="inline-flex min-h-[2rem] min-w-[4.5rem] items-center gap-2 rounded-lg border px-2.5 py-1 text-sm font-medium"
                  style={{
                    borderColor: 'var(--neuron-border)',
                    backgroundColor: 'var(--neuron-bg)',
                    color: resolvedOutput.text ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                  }}
                >
                  {resolvedOutput.text ? (
                    insertAsLatex && latexPreviewHtml ? (
                      <span
                        className="neuron-latex-preview"
                        dangerouslySetInnerHTML={{ __html: latexPreviewHtml }}
                      />
                    ) : (
                      <span>{resolvedOutput.text}</span>
                    )
                  ) : (
                    <span className="text-xs opacity-60">preview...</span>
                  )}
                </div>

                {lastCluster && lastCluster.candidates.length > 0 && (
                  <div
                    className="flex flex-wrap items-center gap-1"
                    aria-label="Symbol alternatives"
                  >
                    {lastCluster.candidates.map((cand) => {
                      const activeSym =
                        symbolOverrides[lastClusterIdx]?.symbol ?? lastCluster.best.symbol;
                      const isSelected = cand.symbol === activeSym;
                      return (
                        <button
                          key={cand.symbol}
                          type="button"
                          data-testid={`drawing-candidate-${cand.symbol}`}
                          onClick={() =>
                            setSymbolOverrides((prev) => ({
                              ...prev,
                              [lastClusterIdx]: {
                                symbol: cand.symbol,
                                latex: cand.latex,
                              },
                            }))
                          }
                          className="cursor-pointer rounded-md border px-2 py-0.5 text-xs font-medium transition-colors"
                          style={{
                            borderColor: isSelected
                              ? 'var(--neuron-accent)'
                              : 'var(--neuron-border)',
                            backgroundColor: isSelected
                              ? 'color-mix(in srgb, var(--neuron-accent) 18%, transparent)'
                              : 'transparent',
                            color: isSelected
                              ? 'var(--neuron-accent)'
                              : 'var(--neuron-text)',
                          }}
                        >
                          {cand.symbol}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!resolvedOutput.text}
                  data-testid="drawing-pad-insert"
                  onClick={() => handleCommitInsert(false)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-default disabled:opacity-40"
                  style={{
                    borderColor: 'var(--neuron-accent)',
                    backgroundColor: 'color-mix(in srgb, var(--neuron-accent) 18%, transparent)',
                    color: 'var(--neuron-accent)',
                  }}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>insert</span>
                </button>
              </div>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
