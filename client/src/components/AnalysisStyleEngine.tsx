import { useEffect, useState, type PointerEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import './analysis-style-engine.css';

const HOVER_SPRING = { type: 'spring', stiffness: 420, damping: 28, mass: 0.7 } as const;

export type WritingStyle =
  | 'standard'
  | 'formal_academic'
  | 'professional'
  | 'detailed_analysis'
  | 'comprehensive_research'
  | 'simplified_explanation';

export type AnalysisDepth = 'concise' | 'balanced' | 'extensive';

export type OutputFormat =
  | 'structured_report'
  | 'executive_summary'
  | 'academic_review'
  | 'bullet_point'
  | 'section_by_section'
  | 'critical_evaluation'
  | 'comparative_insights';

export interface AnalysisPreferences {
  writingStyle: WritingStyle;
  analysisDepth: AnalysisDepth;
  outputFormat: OutputFormat;
  customInstructions: string;
}

export const DEFAULT_ANALYSIS_PREFERENCES: AnalysisPreferences = {
  writingStyle: 'standard',
  analysisDepth: 'balanced',
  outputFormat: 'structured_report',
  customInstructions: '',
};

export const WRITING_STYLES: Array<{ id: WritingStyle; label: string; description: string }> = [
  { id: 'standard', label: 'Standard', description: 'Balanced, readable academic explanations for general understanding.' },
  { id: 'formal_academic', label: 'Formal Academic', description: 'Scholarly terminology and objective phrasing for theses and papers.' },
  { id: 'professional', label: 'Professional', description: 'Polished, precise technical prose without unnecessary filler.' },
  { id: 'detailed_analysis', label: 'Detailed Analysis', description: 'Deep examination of methodology, technical concepts, and outcomes.' },
  { id: 'comprehensive_research', label: 'Comprehensive Research', description: 'Full critical evaluation of assumptions, limits, and future paths.' },
  { id: 'simplified_explanation', label: 'Simplified Explanation', description: 'Accessible breakdown of complex concepts with scientific accuracy.' },
];

export const ANALYSIS_DEPTHS: Array<{ id: AnalysisDepth; label: string; description: string }> = [
  { id: 'concise', label: 'Concise', description: 'Focused, essential takeaways only.' },
  { id: 'balanced', label: 'Balanced', description: 'Moderate depth with clear academic detail.' },
  { id: 'extensive', label: 'Extensive', description: 'Deep examination, context, and critical insights.' },
];

export const OUTPUT_FORMATS: Array<{ id: OutputFormat; label: string; description: string }> = [
  { id: 'structured_report', label: 'Structured Research Report', description: 'Organized headings and clearly separated components.' },
  { id: 'executive_summary', label: 'Executive Summary', description: 'Headline goals, methods, findings, and takeaways.' },
  { id: 'academic_review', label: 'Academic Review', description: 'Significance, originality, strengths, and weaknesses.' },
  { id: 'bullet_point', label: 'Bullet-Point Analysis', description: 'Scannable bullets highlighting key insights.' },
  { id: 'section_by_section', label: 'Section-by-Section Analysis', description: 'Follows Abstract, Intro, Methods, Results, Discussion.' },
  { id: 'critical_evaluation', label: 'Critical Evaluation', description: 'Reliability, assumptions, biases, and evidence validity.' },
  { id: 'comparative_insights', label: 'Comparative Insights', description: 'Connections to broader directions within the source text.' },
];

const EXAMPLE_INSTRUCTIONS = [
  'Focus extensively on the research methodology.',
  'Explain the mathematical models and technical concepts.',
  'Emphasize research limitations and future directions.',
  'Evaluate the reliability of experimental results.',
  'Identify potential research gaps.',
];

const PROCESSING_MESSAGES = [
  'Preparing research document...',
  'Extracting paper content...',
  'Examining research objectives...',
  'Analyzing methodology...',
  'Evaluating experimental findings...',
  'Identifying research limitations...',
  'Structuring academic analysis...',
  'Finalizing your research report...',
];

export function AnalysisStyleEngine({
  value,
  onChange,
  onReset,
  disabled = false,
}: {
  value: AnalysisPreferences;
  onChange: (next: AnalysisPreferences) => void;
  onReset: () => void;
  disabled?: boolean;
}) {
  const [advancedOpen, setAdvancedOpen] = useState(() => Boolean(value.customInstructions.trim()));
  const reducedMotion = Boolean(useReducedMotion());

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (reducedMotion || disabled) return;
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    target.style.setProperty('--mx', `${x}px`);
    target.style.setProperty('--my', `${y}px`);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLElement>) => {
    event.currentTarget.style.removeProperty('--mx');
    event.currentTarget.style.removeProperty('--my');
  };

  const activeStyleLabel = WRITING_STYLES.find((item) => item.id === value.writingStyle)?.label || 'Standard';
  const activeDepthLabel = ANALYSIS_DEPTHS.find((item) => item.id === value.analysisDepth)?.label || 'Balanced';
  const activeFormatLabel = OUTPUT_FORMATS.find((item) => item.id === value.outputFormat)?.label || 'Structured Research Report';

  return (
    <section id="analysis-style-engine" className="ase-panel" aria-label="AI Analysis Style Engine">
      <div className="ase-header">
        <div>
          <div className="ase-kicker">
            <i className="ase-kicker-dot" aria-hidden="true" />
            00 · ANALYSIS STYLE ENGINE
          </div>
          <h3>Customize AI writing, depth &amp; structure</h3>
          <p>Tailor how Gemini writes, structures, and focuses your source-grounded paper analysis.</p>
        </div>
        <button
          type="button"
          className="ase-reset-btn"
          onClick={onReset}
          disabled={disabled}
        >
          <RotateCcw size={13} /> Reset to Default
        </button>
      </div>

      <div className="ase-summary-bar" aria-live="polite">
        <span className="ase-summary-label">Active config</span>
        <span className="ase-summary-pill">{activeStyleLabel}</span>
        <span className="ase-summary-pill">{activeDepthLabel}</span>
        <span className="ase-summary-pill">{activeFormatLabel}</span>
        {value.customInstructions.trim() && <span className="ase-summary-pill">Custom instructions active</span>}
      </div>

      <div className="ase-bento-grid">
        <div className="ase-bento-cell">
          <div className="ase-section-head">
            <span className="ase-section-title">
              <span className="ase-index">01</span> Writing Style
            </span>
            <span className="ase-section-hint">Voice, register &amp; analytical tone</span>
          </div>
          <div className="ase-style-grid" role="group" aria-label="Writing Style">
            {WRITING_STYLES.map((style) => {
              const selected = value.writingStyle === style.id;
              return (
                <motion.button
                  key={style.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  className={`ase-card ase-interactive${selected ? ' is-selected' : ''}`}
                  onClick={() => onChange({ ...value, writingStyle: style.id })}
                  onPointerMove={handlePointerMove}
                  onPointerLeave={handlePointerLeave}
                  whileHover={reducedMotion || disabled ? undefined : { y: -4, scale: 1.018 }}
                  whileTap={reducedMotion || disabled ? undefined : { scale: 0.978 }}
                  transition={HOVER_SPRING}
                >
                  <span className="ase-spotlight" aria-hidden="true" />
                  <span className="ase-sheen" aria-hidden="true" />
                  <div className="ase-card-top">
                    <strong>{style.label}</strong>
                    <AnimatePresence>
                      {selected && (
                        <motion.span
                          className="ase-check"
                          initial={reducedMotion ? false : { scale: 0.5, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={reducedMotion ? undefined : { scale: 0.5, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                        >
                          <Check size={11} strokeWidth={3} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <small>{style.description}</small>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="ase-bento-cell ase-bento-depth">
          <div className="ase-section-head">
            <span className="ase-section-title">
              <span className="ase-index">02</span> Analysis Depth
            </span>
          </div>
          <div className="ase-depth-group" role="group" aria-label="Analysis Depth">
            {ANALYSIS_DEPTHS.map((depth) => {
              const selected = value.analysisDepth === depth.id;
              return (
                <motion.button
                  key={depth.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  className={`ase-depth-btn ase-interactive${selected ? ' is-selected' : ''}`}
                  onClick={() => onChange({ ...value, analysisDepth: depth.id })}
                  onPointerMove={handlePointerMove}
                  onPointerLeave={handlePointerLeave}
                  whileHover={reducedMotion || disabled ? undefined : { x: 4, scale: 1.01 }}
                  whileTap={reducedMotion || disabled ? undefined : { scale: 0.982 }}
                  transition={HOVER_SPRING}
                >
                  <span className="ase-spotlight" aria-hidden="true" />
                  {selected && (
                    <motion.span
                      layoutId={reducedMotion ? undefined : 'ase-depth-active-pill'}
                      className="ase-depth-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <strong>{depth.label}</strong>
                  <small>{depth.description}</small>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="ase-bento-cell ase-bento-format">
          <div className="ase-section-head">
            <span className="ase-section-title">
              <span className="ase-index">03</span> Output Format
            </span>
            <span className="ase-section-hint">Document structure &amp; presentation</span>
          </div>
          <div className="ase-format-grid" role="group" aria-label="Output Format">
            {OUTPUT_FORMATS.map((format) => {
              const selected = value.outputFormat === format.id;
              return (
                <motion.button
                  key={format.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  className={`ase-card ase-interactive${selected ? ' is-selected' : ''}`}
                  onClick={() => onChange({ ...value, outputFormat: format.id })}
                  onPointerMove={handlePointerMove}
                  onPointerLeave={handlePointerLeave}
                  whileHover={reducedMotion || disabled ? undefined : { y: -4, scale: 1.018 }}
                  whileTap={reducedMotion || disabled ? undefined : { scale: 0.978 }}
                  transition={HOVER_SPRING}
                >
                  <span className="ase-spotlight" aria-hidden="true" />
                  <span className="ase-sheen" aria-hidden="true" />
                  <div className="ase-card-top">
                    <strong>{format.label}</strong>
                    <AnimatePresence>
                      {selected && (
                        <motion.span
                          className="ase-check"
                          initial={reducedMotion ? false : { scale: 0.5, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={reducedMotion ? undefined : { scale: 0.5, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                        >
                          <Check size={11} strokeWidth={3} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <small>{format.description}</small>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="ase-bento-cell">
          <motion.button
            type="button"
            className="ase-collapse-trigger ase-interactive"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((open) => !open)}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            whileHover={reducedMotion ? undefined : { y: -2, scale: 1.004 }}
            whileTap={reducedMotion ? undefined : { scale: 0.992 }}
            transition={HOVER_SPRING}
          >
            <span className="ase-spotlight" aria-hidden="true" />
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="ase-index">04</span>
              <SlidersHorizontal size={14} /> Advanced Custom Instructions
            </span>
            <ChevronDown
              size={15}
              style={{
                transform: advancedOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
              }}
            />
          </motion.button>

          <AnimatePresence initial={false}>
            {advancedOpen && (
              <motion.div
                className="ase-collapse-body"
                initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <textarea
                  className="ase-textarea"
                  aria-label="Advanced Custom Instructions"
                  disabled={disabled}
                  maxLength={1500}
                  value={value.customInstructions}
                  onChange={(event) => onChange({ ...value, customInstructions: event.target.value })}
                  placeholder="Tell the AI how you want your research paper analyzed..."
                />
                <div className="ase-example-chips" aria-label="Example custom instructions">
                  {EXAMPLE_INSTRUCTIONS.map((example) => (
                    <motion.button
                      key={example}
                      type="button"
                      disabled={disabled}
                      className="ase-example-chip ase-interactive"
                      onPointerMove={handlePointerMove}
                      onPointerLeave={handlePointerLeave}
                      whileHover={reducedMotion || disabled ? undefined : { y: -2, scale: 1.03 }}
                      whileTap={reducedMotion || disabled ? undefined : { scale: 0.96 }}
                      transition={HOVER_SPRING}
                      onClick={() => {
                        const current = value.customInstructions.trim();
                        const next = current ? `${current}\n${example}` : example;
                        onChange({ ...value, customInstructions: next.slice(0, 1500) });
                      }}
                    >
                      + {example}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export function AnalysisProcessingPanel({ active }: { active: boolean }) {
  const [stepIndex, setStepIndex] = useState(0);
  const reducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    if (!active) {
      setStepIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setStepIndex((index) => (index + 1) % PROCESSING_MESSAGES.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [active]);

  if (!active) return null;

  return (
    <motion.div
      className="ase-processing"
      role="status"
      aria-live="polite"
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
      transition={{ duration: 0.25 }}
    >
      <div className="ase-processing-head">
        <motion.div
          className="ase-processing-orb"
          animate={reducedMotion ? undefined : { rotate: 360 }}
          transition={reducedMotion ? undefined : { duration: 7, repeat: Infinity, ease: 'linear' }}
        >
          <Sparkles size={18} />
        </motion.div>
        <div className="ase-processing-copy">
          <strong>Generating source-grounded research analysis</strong>
          <div className="ase-processing-status">
            <AnimatePresence mode="wait">
              <motion.span
                key={stepIndex}
                initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
              >
                {PROCESSING_MESSAGES[stepIndex]}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
      </div>
      <div className="ase-indeterminate-track" aria-hidden="true">
        <div className="ase-indeterminate-bar" />
      </div>
      <div className="ase-skeleton-grid" aria-hidden="true">
        <div className="ase-skeleton-card" />
        <div className="ase-skeleton-card" />
        <div className="ase-skeleton-card" />
        <div className="ase-skeleton-card" />
      </div>
    </motion.div>
  );
}
