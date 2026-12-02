import { AnimatePresence, motion } from 'motion/react';

export interface AnimatedInsightMetric {
  key: string;
  testId: string;
  value: number | string;
  suffix?: string;
}

interface InsightsBarProps {
  metrics: AnimatedInsightMetric[];
  dateInfo: { label: string; isPreviousDay: boolean } | null;
}

export function InsightsBar({ metrics, dateInfo }: InsightsBarProps) {
  return (
    <motion.div
      key="document-insights"
      initial={{ opacity: 0 }}
      animate={{ opacity: 0.84 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="flex flex-wrap items-center justify-end gap-1.5 text-xs tabular-nums transition-opacity duration-150 hover:opacity-100"
      style={{ color: 'var(--neuron-muted)' }}
      data-testid="document-insights"
    >
      <AnimatePresence initial={false}>
        {metrics.map((item, idx) => (
          <motion.span
            key={item.key}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {idx > 0 && (
              <span aria-hidden="true" className="opacity-65">
                ·
              </span>
            )}
            <span
              data-testid={item.testId}
              className="inline-flex items-baseline gap-1"
            >
              <span className="tabular-nums">{item.value}</span>
              {typeof item.value === 'number' && item.suffix && (
                <span>{item.suffix}</span>
              )}
            </span>
          </motion.span>
        ))}

        {metrics.length > 0 && dateInfo && (
          <motion.span
            key="insight-date-separator"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.6 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            data-testid="insight-date-separator"
            aria-hidden="true"
            className="px-0.5"
          >
            |
          </motion.span>
        )}

        {dateInfo && (
          <motion.span
            key="insight-date-chip"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            data-testid="insight-date"
            data-previous-day={dateInfo.isPreviousDay ? 'true' : 'false'}
            className="inline-flex items-baseline whitespace-nowrap"
            style={
              dateInfo.isPreviousDay
                ? { color: 'var(--neuron-accent)' }
                : undefined
            }
          >
            {dateInfo.label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
