import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { motion } from 'motion/react';
import { Check, Code2, Grid2x2, Sigma, X } from 'lucide-react';
import {
  LATEX_SLOT_TEMPLATES,
  LATEX_SYMBOL_GROUPS,
  getLatexSlotTemplate,
  parseLatexToSlotEditorState,
  renderLatexToHtml,
  type LatexSlotTemplateId,
} from '../utils/latex';

export interface LatexComposerState {
  lineIndex: number;
  start: number;
  end: number;
  tex: string;
  displayMode: boolean;
  isEditing?: boolean;
  activeGroupIdx: number;
  mode: 'visual' | 'raw';
  slotTemplateId: LatexSlotTemplateId | null;
  slotValues: Record<string, string>;
  activeSlotKey: string | null;
  top: number;
  left: number;
}

interface LatexComposerPopoverProps {
  popoverRef: RefObject<HTMLDivElement | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  state: LatexComposerState;
  onChangeState: (
    updater: (prev: LatexComposerState | null) => LatexComposerState | null,
  ) => void;
  onCommit: (tex: string, displayMode: boolean) => void;
  onCancel: () => void;
}

const slotBoxCls =
  'min-w-[2.4rem] rounded-md border px-2 py-1 text-center font-mono text-xs text-[var(--neuron-text)] placeholder:opacity-40 focus:outline-none transition-colors';

const slotBoxStyle = (active: boolean): React.CSSProperties => ({
  backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 65%, transparent)',
  borderColor: active ? 'var(--neuron-accent)' : 'var(--neuron-border)',
  boxShadow: active
    ? '0 0 0 1px color-mix(in srgb, var(--neuron-accent) 40%, transparent)'
    : undefined,
});

export function LatexComposerPopover({
  popoverRef,
  inputRef,
  state,
  onChangeState,
  onCommit,
  onCancel,
}: LatexComposerPopoverProps) {
  const firstSlotRef = useRef<HTMLInputElement | null>(null);
  const slotRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const activeTemplate = useMemo(
    () =>
      state.slotTemplateId
        ? getLatexSlotTemplate(state.slotTemplateId) ?? null
        : null,
    [state.slotTemplateId],
  );

  useEffect(() => {
    if (state.mode === 'visual' && activeTemplate) {
      window.requestAnimationFrame(() => {
        firstSlotRef.current?.focus();
      });
    } else if (state.mode === 'raw') {
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [state.mode, state.slotTemplateId, activeTemplate, inputRef]);

  const updateSlotValue = (key: string, val: string) => {
    onChangeState((prev) => {
      if (!prev || !prev.slotTemplateId) return prev;
      const tmpl = getLatexSlotTemplate(prev.slotTemplateId);
      if (!tmpl) return prev;
      const nextValues = { ...prev.slotValues, [key]: val };
      return {
        ...prev,
        slotValues: nextValues,
        tex: tmpl.buildTex(nextValues),
      };
    });
  };

  const selectTemplate = (templateId: LatexSlotTemplateId) => {
    const tmpl = getLatexSlotTemplate(templateId);
    if (!tmpl) return;
    const defaults: Record<string, string> = {};
    for (const f of tmpl.fields) {
      defaults[f.key] = f.defaultValue ?? '';
    }
    onChangeState((prev) =>
      prev
        ? {
            ...prev,
            mode: 'visual',
            slotTemplateId: templateId,
            slotValues: defaults,
            activeSlotKey: tmpl.fields[0]?.key ?? null,
            tex: tmpl.buildTex(defaults),
          }
        : prev,
    );
  };

  const handleInsertSnippet = (snippet: string, templateId?: LatexSlotTemplateId) => {
    if (templateId) {
      selectTemplate(templateId);
      return;
    }

    if (state.mode === 'visual' && activeTemplate) {
      const targetKey = state.activeSlotKey ?? activeTemplate.fields[0]?.key;
      if (targetKey) {
        const slotEl = slotRefs.current[targetKey];
        const curVal = state.slotValues[targetKey] ?? '';
        const s = slotEl?.selectionStart ?? curVal.length;
        const e = slotEl?.selectionEnd ?? curVal.length;
        const nextSlotVal = curVal.slice(0, s) + snippet + curVal.slice(e);
        updateSlotValue(targetKey, nextSlotVal);
        window.requestAnimationFrame(() => {
          const target = slotRefs.current[targetKey];
          if (target) {
            target.focus();
            const pos = s + snippet.length;
            target.setSelectionRange(pos, pos);
          }
        });
        return;
      }
    }

    const input = inputRef.current;
    onChangeState((prev) => {
      if (!prev) return prev;
      const curStart = input?.selectionStart ?? prev.tex.length;
      const curEnd = input?.selectionEnd ?? prev.tex.length;
      const nextTex =
        prev.tex.slice(0, curStart) + snippet + prev.tex.slice(curEnd);
      const emptyBraceIdx = snippet.indexOf('{}');
      const nextCaret =
        emptyBraceIdx !== -1
          ? curStart + emptyBraceIdx + 1
          : curStart + snippet.length;
      window.requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextCaret, nextCaret);
        }
      });
      return { ...prev, mode: 'raw', tex: nextTex };
    });
  };

  const handleSlotKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    fieldIndex: number,
    totalFields: number,
    fields: Array<{ key: string }>,
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      onCommit(state.tex, state.displayMode);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    } else if (e.key === 'Tab' && !e.shiftKey && fieldIndex < totalFields - 1) {
      e.preventDefault();
      e.stopPropagation();
      const nextKey = fields[fieldIndex + 1]?.key;
      if (nextKey) {
        onChangeState((p) => (p ? { ...p, activeSlotKey: nextKey } : p));
        slotRefs.current[nextKey]?.focus();
      }
    } else if (e.key === 'Tab' && e.shiftKey && fieldIndex > 0) {
      e.preventDefault();
      e.stopPropagation();
      const prevKey = fields[fieldIndex - 1]?.key;
      if (prevKey) {
        onChangeState((p) => (p ? { ...p, activeSlotKey: prevKey } : p));
        slotRefs.current[prevKey]?.focus();
      }
    }
  };

  const renderSlotInput = (
    key: string,
    placeholder: string,
    idx: number,
    fields: Array<{ key: string }>,
    widthClass = 'w-20',
  ) => (
    <input
      key={key}
      ref={(el) => {
        slotRefs.current[key] = el;
        if (idx === 0) firstSlotRef.current = el;
      }}
      type="text"
      data-testid={`latex-slot-${key}`}
      data-composer-input="1"
      aria-label={key}
      value={state.slotValues[key] ?? ''}
      placeholder={placeholder}
      onFocus={() =>
        onChangeState((p) => (p ? { ...p, activeSlotKey: key } : p))
      }
      onChange={(e) => updateSlotValue(key, e.target.value)}
      onKeyDown={(e) => handleSlotKeyDown(e, idx, fields.length, fields)}
      className={`${slotBoxCls} ${widthClass}`}
      style={slotBoxStyle(state.activeSlotKey === key)}
    />
  );

  const renderVisualSlotDiagram = () => {
    if (!activeTemplate) return null;
    const fields = activeTemplate.fields;

    if (activeTemplate.id === 'frac') {
      return (
        <div className="flex flex-col items-center gap-1.5 py-1" data-testid="latex-visual-frac">
          {renderSlotInput('num', 'numerator', 0, fields, 'w-28')}
          <div
            className="h-[1.5px] w-32 rounded-full"
            style={{ backgroundColor: 'var(--neuron-text)', opacity: 0.72 }}
          />
          {renderSlotInput('den', 'denominator', 1, fields, 'w-28')}
        </div>
      );
    }

    if (activeTemplate.id === 'sqrt') {
      return (
        <div className="flex items-center justify-center gap-1.5 py-1" data-testid="latex-visual-sqrt">
          <span
            className="font-serif text-2xl leading-none select-none"
            style={{ color: 'var(--neuron-accent)' }}
          >
            √
          </span>
          <div
            className="border-t pt-1"
            style={{ borderColor: 'var(--neuron-text)' }}
          >
            {renderSlotInput('rad', 'x', 0, fields, 'w-28')}
          </div>
        </div>
      );
    }

    if (activeTemplate.id === 'nthroot') {
      return (
        <div className="flex items-center justify-center gap-1 py-1">
          <div className="-mt-4">
            {renderSlotInput('idx', 'n', 0, fields, 'w-12')}
          </div>
          <span
            className="font-serif text-2xl leading-none select-none"
            style={{ color: 'var(--neuron-accent)' }}
          >
            √
          </span>
          <div
            className="border-t pt-1"
            style={{ borderColor: 'var(--neuron-text)' }}
          >
            {renderSlotInput('rad', 'x', 1, fields, 'w-24')}
          </div>
        </div>
      );
    }

    if (activeTemplate.id === 'pow' || activeTemplate.id === 'sub') {
      const secondKey = activeTemplate.id === 'pow' ? 'exp' : 'sub';
      const secondPh = activeTemplate.id === 'pow' ? 'n' : 'i';
      return (
        <div className="flex items-center justify-center gap-1 py-1">
          {renderSlotInput('base', 'x', 0, fields, 'w-20')}
          <div className={activeTemplate.id === 'pow' ? '-mt-4' : 'mt-4'}>
            {renderSlotInput(secondKey, secondPh, 1, fields, 'w-16')}
          </div>
        </div>
      );
    }

    if (activeTemplate.id === 'int' || activeTemplate.id === 'sum' || activeTemplate.id === 'prod') {
      const sym =
        activeTemplate.id === 'int' ? '∫' : activeTemplate.id === 'sum' ? '∑' : '∏';
      return (
        <div className="flex items-center justify-center gap-2.5 py-1">
          <div className="flex flex-col items-center gap-1">
            {renderSlotInput('upper', activeTemplate.fields[1].placeholder, 1, fields, 'w-16')}
            <span
              className="font-serif text-2xl leading-none select-none"
              style={{ color: 'var(--neuron-accent)' }}
            >
              {sym}
            </span>
            {renderSlotInput('lower', activeTemplate.fields[0].placeholder, 0, fields, 'w-16')}
          </div>
          {renderSlotInput('body', activeTemplate.fields[2].placeholder, 2, fields, 'w-28')}
        </div>
      );
    }

    if (activeTemplate.id === 'lim') {
      return (
        <div className="flex items-center justify-center gap-2 py-1">
          <div className="flex flex-col items-center gap-1">
            <span className="font-serif text-lg font-medium text-[var(--neuron-text)]">
              lim
            </span>
            <div className="flex items-center gap-1">
              {renderSlotInput('var', 'x', 0, fields, 'w-11')}
              <span className="text-xs" style={{ color: 'var(--neuron-muted)' }}>
                →
              </span>
              {renderSlotInput('target', '∞', 1, fields, 'w-14')}
            </div>
          </div>
          {renderSlotInput('body', 'f(x)', 2, fields, 'w-24')}
        </div>
      );
    }

    if (activeTemplate.id === 'binom') {
      return (
        <div className="flex items-center justify-center gap-1.5 py-1">
          <span className="text-3xl font-light opacity-60">(</span>
          <div className="flex flex-col items-center gap-1.5">
            {renderSlotInput('n', 'n', 0, fields, 'w-16')}
            {renderSlotInput('k', 'k', 1, fields, 'w-16')}
          </div>
          <span className="text-3xl font-light opacity-60">)</span>
        </div>
      );
    }

    if (activeTemplate.id === 'pmatrix' || activeTemplate.id === 'cases') {
      return (
        <div className="flex items-center justify-center gap-1.5 py-1">
          <span className="text-3xl font-light opacity-60">
            {activeTemplate.id === 'pmatrix' ? '(' : '{'}
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {fields.map((f, idx) =>
              renderSlotInput(f.key, f.placeholder, idx, fields, 'w-20'),
            )}
          </div>
          {activeTemplate.id === 'pmatrix' && (
            <span className="text-3xl font-light opacity-60">)</span>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-center gap-2 py-1">
        {fields.map((f, idx) =>
          renderSlotInput(f.key, f.placeholder, idx, fields, 'w-24'),
        )}
      </div>
    );
  };

  const canUseVisual = Boolean(
    activeTemplate || parseLatexToSlotEditorState(state.tex),
  );

  return (
    <motion.div
      ref={popoverRef}
      role="dialog"
      aria-label="LaTeX equation"
      data-testid="latex-composer-popover"
      initial={{ opacity: 0, y: -5, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -3, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 30, mass: 0.52 }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-30 w-[25rem] max-w-[calc(100vw-2rem)] rounded-xl border p-3 shadow-2xl backdrop-blur-md"
      style={{
        top: state.top,
        left: state.left,
        backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 95%, #0a0a0c 5%)',
        borderColor: 'var(--neuron-border)',
      }}
    >
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 text-xs font-medium"
          style={{ color: 'var(--neuron-accent)' }}
        >
          <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{state.isEditing ? 'edit math' : 'latex math'}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="latex-mode-toggle"
            title={
              state.mode === 'visual'
                ? 'Switch to raw LaTeX code'
                : 'Switch to visual math boxes'
            }
            onClick={() => {
              if (state.mode === 'visual') {
                onChangeState((prev) => (prev ? { ...prev, mode: 'raw' } : prev));
              } else {
                const parsed = parseLatexToSlotEditorState(state.tex);
                if (parsed) {
                  onChangeState((prev) =>
                    prev
                      ? {
                          ...prev,
                          mode: 'visual',
                          slotTemplateId: parsed.templateId,
                          slotValues: parsed.values,
                        }
                      : prev,
                  );
                } else {
                  selectTemplate(state.slotTemplateId ?? 'frac');
                }
              }
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors"
            style={{
              borderColor:
                state.mode === 'visual' && canUseVisual
                  ? 'var(--neuron-accent)'
                  : 'var(--neuron-border)',
              color:
                state.mode === 'visual' && canUseVisual
                  ? 'var(--neuron-accent)'
                  : 'var(--neuron-muted)',
            }}
          >
            {state.mode === 'visual' ? (
              <>
                <Code2 className="h-3 w-3" aria-hidden="true" />
                <span>raw tex</span>
              </>
            ) : (
              <>
                <Grid2x2 className="h-3 w-3" aria-hidden="true" />
                <span>visual boxes</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="latex-display-toggle"
            onClick={() =>
              onChangeState((prev) =>
                prev ? { ...prev, displayMode: !prev.displayMode } : prev,
              )
            }
            className="cursor-pointer rounded-md border px-2 py-0.5 text-[11px] transition-colors"
            style={{
              borderColor: state.displayMode
                ? 'var(--neuron-accent)'
                : 'var(--neuron-border)',
              color: state.displayMode
                ? 'var(--neuron-accent)'
                : 'var(--neuron-muted)',
            }}
          >
            {state.displayMode ? 'display $$' : 'inline $'}
          </button>

          <button
            type="button"
            aria-label="Close latex composer"
            onClick={onCancel}
            className="cursor-pointer rounded-md p-1 transition-colors hover:text-[var(--neuron-text)]"
            style={{ color: 'var(--neuron-muted)' }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Visual Template Quick Switcher */}
      {state.mode === 'visual' && (
        <div
          className="mb-2 flex flex-wrap items-center gap-1"
          aria-label="Visual math templates"
        >
          {LATEX_SLOT_TEMPLATES.map((tmpl) => {
            const active = tmpl.id === state.slotTemplateId;
            return (
              <button
                key={tmpl.id}
                type="button"
                data-testid={`latex-template-${tmpl.id}`}
                title={tmpl.title}
                onClick={() => selectTemplate(tmpl.id)}
                className="shrink-0 cursor-pointer rounded-md border px-2 py-0.5 text-[11px] transition-colors"
                style={{
                  borderColor: active
                    ? 'var(--neuron-accent)'
                    : 'var(--neuron-border)',
                  backgroundColor: active
                    ? 'color-mix(in srgb, var(--neuron-accent) 16%, transparent)'
                    : 'transparent',
                  color: active ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
                }}
              >
                {tmpl.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Visual Calculator Box Editor OR Raw LaTeX Input */}
      {state.mode === 'visual' && activeTemplate ? (
        <div
          className="rounded-lg border px-3 py-2"
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--neuron-bg) 48%, transparent)',
            borderColor: 'var(--neuron-border)',
          }}
        >
          {renderVisualSlotDiagram()}
          <p
            className="mt-1 text-center text-[10px]"
            style={{ color: 'var(--neuron-muted)' }}
          >
            tab between boxes · enter to insert
          </p>
        </div>
      ) : (
        <input
          ref={inputRef}
          type="text"
          data-testid="latex-composer-input"
          data-composer-input="1"
          value={state.tex}
          placeholder="\\frac{a}{b} + \\sqrt{x}"
          onChange={(e) => {
            const val = e.target.value;
            onChangeState((prev) => (prev ? { ...prev, tex: val } : prev));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              onCommit(state.tex, state.displayMode);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onCancel();
            }
          }}
          className="w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs text-[var(--neuron-text)] placeholder:opacity-45 focus:outline-none"
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--neuron-bg) 55%, transparent)',
            borderColor: 'var(--neuron-border)',
          }}
        />
      )}

      {/* Live KaTeX Preview */}
      {state.tex.trim() && (
        <div
          data-testid="latex-live-preview"
          className="neuron-latex-preview mt-2 flex min-h-9 items-center justify-center overflow-x-auto rounded-lg border px-3 py-1.5"
          style={{
            borderColor: 'var(--neuron-border)',
            backgroundColor:
              'color-mix(in srgb, var(--neuron-bg) 42%, transparent)',
          }}
          dangerouslySetInnerHTML={{
            __html: renderLatexToHtml(state.tex, state.displayMode).html,
          }}
        />
      )}

      {/* Full Categorized LaTeX Symbol Palette */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1">
        {LATEX_SYMBOL_GROUPS.map((group, idx) => {
          const active = idx === state.activeGroupIdx;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() =>
                onChangeState((prev) =>
                  prev ? { ...prev, activeGroupIdx: idx } : prev,
                )
              }
              className="shrink-0 cursor-pointer rounded-md px-2 py-0.5 text-[11px] transition-colors"
              style={{
                backgroundColor: active
                  ? 'color-mix(in srgb, var(--neuron-accent) 16%, transparent)'
                  : 'transparent',
                color: active ? 'var(--neuron-accent)' : 'var(--neuron-muted)',
              }}
            >
              {group.label}
            </button>
          );
        })}
      </div>

      <div className="mt-1 grid max-h-36 grid-cols-5 gap-1 overflow-y-auto pr-0.5">
        {(
          LATEX_SYMBOL_GROUPS[state.activeGroupIdx] ?? LATEX_SYMBOL_GROUPS[0]
        ).items.map((sym) => (
          <button
            key={sym.tex + sym.label}
            type="button"
            data-testid="latex-symbol-btn"
            title={sym.command ? `${sym.title} (/${sym.command})` : sym.title}
            onClick={() => handleInsertSnippet(sym.tex, sym.templateId)}
            className="flex h-8 cursor-pointer items-center justify-center rounded-md border text-xs transition-colors hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-accent)]"
            style={{
              borderColor: 'var(--neuron-border)',
              color: 'var(--neuron-text)',
              backgroundColor:
                'color-mix(in srgb, var(--neuron-bg) 35%, transparent)',
            }}
          >
            {sym.label}
          </button>
        ))}
      </div>

      {/* Footer Actions */}
      <div className="mt-2.5 flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="cursor-pointer rounded-lg px-2.5 py-1 text-xs transition-colors hover:text-[var(--neuron-text)]"
          style={{ color: 'var(--neuron-muted)' }}
        >
          cancel
        </button>
        <button
          type="button"
          data-testid="latex-composer-submit"
          onClick={() => onCommit(state.tex, state.displayMode)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
          style={{
            borderColor: 'var(--neuron-accent)',
            backgroundColor:
              'color-mix(in srgb, var(--neuron-accent) 16%, transparent)',
            color: 'var(--neuron-accent)',
          }}
        >
          <Check className="h-3 w-3" aria-hidden="true" />
          <span>{state.isEditing ? 'update' : 'insert'}</span>
        </button>
      </div>
    </motion.div>
  );
}
