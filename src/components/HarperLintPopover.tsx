import type { RefObject } from 'react';
import { motion } from 'motion/react';
import { Ban, BookPlus, EyeOff, Sparkles, Trash2 } from 'lucide-react';
import type { HarperSuggestion, NeuronLintIssue } from '../utils/harperEngine';

export interface HarperPopoverState {
  lineIndex: number;
  issue: NeuronLintIssue;
  top: number;
  left: number;
}

interface HarperLintPopoverProps {
  popoverRef: RefObject<HTMLDivElement | null>;
  state: HarperPopoverState;
  onAcceptSuggestion: (suggestion: HarperSuggestion) => void;
  onAddToDictionary: () => void;
  onIgnoreInNote: () => void;
  onDisableRule?: (ruleKey: string) => void;
}

export function HarperLintPopover({
  popoverRef,
  state,
  onAcceptSuggestion,
  onAddToDictionary,
  onIgnoreInNote,
  onDisableRule,
}: HarperLintPopoverProps) {
  const { issue, top, left } = state;
  const isGrammar = issue.severity === 'grammar';
  const accentColor = isGrammar
    ? 'color-mix(in srgb, #f59e0b 84%, var(--neuron-accent) 16%)'
    : 'var(--neuron-accent)';

  return (
    <motion.div
      ref={popoverRef}
      role="dialog"
      aria-label={`${issue.kindPretty} suggestions for ${issue.word}`}
      data-testid="spellcheck-popover"
      data-severity={issue.severity}
      initial={{ opacity: 0, y: -6, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 30, mass: 0.52 }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-30 w-72 max-w-[calc(100vw-2rem)] rounded-xl border p-2.5 shadow-2xl backdrop-blur-md"
      style={{
        top,
        left,
        backgroundColor: 'color-mix(in srgb, var(--neuron-surface) 95%, #0a0a0c 5%)',
        borderColor: 'var(--neuron-border)',
      }}
    >
      {/* Header */}
      <div
        className="mb-1.5 flex items-center justify-between gap-2 border-b px-1.5 pb-1.5 text-[11px]"
        style={{
          borderColor: 'var(--neuron-border)',
          color: 'var(--neuron-muted)',
        }}
      >
        <span className="truncate font-medium text-[var(--neuron-text)]">
          "{issue.word}"
        </span>
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold lowercase"
          style={{
            color: accentColor,
            backgroundColor: `color-mix(in srgb, ${accentColor} 14%, transparent)`,
          }}
        >
          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
          <span>{issue.kindPretty.toLowerCase()}</span>
        </span>
      </div>

      {/* Harper Explanation */}
      {issue.message && (
        <p
          data-testid="harper-issue-message"
          className="mb-2 px-1.5 text-xs leading-relaxed"
          style={{ color: 'var(--neuron-muted)' }}
        >
          {issue.message.split(/(`[^`]+`)/g).map((part, idx) =>
            part.startsWith('`') && part.endsWith('`') && part.length >= 2 ? (
              <span
                key={idx}
                className="rounded px-1 py-0.2 font-medium text-[var(--neuron-text)]"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--neuron-border) 55%, transparent)',
                }}
              >
                {part.slice(1, -1)}
              </span>
            ) : (
              part
            ),
          )}
        </p>
      )}

      {/* Animated Suggestions */}
      {issue.suggestions.length > 0 ? (
        <ul className="mb-2 flex flex-col gap-1">
          {issue.suggestions.slice(0, 6).map((suggestion, idx) => (
            <motion.li
              key={`${suggestion.kind}-${suggestion.text}-${idx}`}
              initial={{ opacity: 0, x: -5 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.16,
                delay: idx * 0.025,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <button
                type="button"
                data-testid="harper-suggestion-btn"
                onClick={() => onAcceptSuggestion(suggestion)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm font-medium transition-colors hover:bg-white/8"
                style={{ color: accentColor }}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  {suggestion.kind === 'remove' && (
                    <Trash2 className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                  )}
                  <span className="truncate">{suggestion.label}</span>
                </span>
                {idx === 0 && (
                  <span
                    className="shrink-0 text-[10px] font-normal opacity-60"
                    style={{ color: 'var(--neuron-muted)' }}
                  >
                    apply
                  </span>
                )}
              </button>
            </motion.li>
          ))}
        </ul>
      ) : (
        <p
          className="mb-2 px-2 py-1 text-xs"
          style={{ color: 'var(--neuron-muted)' }}
        >
          no suggestions
        </p>
      )}

      {/* Footer Actions */}
      <div
        className="flex flex-col gap-0.5 border-t pt-1.5"
        style={{ borderColor: 'var(--neuron-border)' }}
      >
        {issue.severity === 'spelling' && (
          <button
            type="button"
            data-testid="harper-add-dict-btn"
            onClick={onAddToDictionary}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-white/5 hover:text-[var(--neuron-text)]"
            style={{ color: 'var(--neuron-muted)' }}
          >
            <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>add to dictionary</span>
          </button>
        )}
        <button
          type="button"
          data-testid="harper-ignore-btn"
          onClick={onIgnoreInNote}
          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-white/5 hover:text-[var(--neuron-text)]"
          style={{ color: 'var(--neuron-muted)' }}
        >
          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>ignore in note</span>
        </button>
        {onDisableRule && issue.ruleKey && issue.ruleKey !== 'SpellCheck' && (
          <button
            type="button"
            data-testid="harper-disable-rule-btn"
            onClick={() => onDisableRule(issue.ruleKey!)}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-white/5 hover:text-[var(--neuron-text)]"
            style={{ color: 'var(--neuron-muted)' }}
          >
            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
            <span>disable "{issue.ruleKey}" rule</span>
          </button>
        )}
      </div>
    </motion.div>
  );
}
