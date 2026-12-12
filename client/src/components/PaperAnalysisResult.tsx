import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Copy, Download, FileDown, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import GlassPillButton from './GlassPillButton';
import VisualIntelligenceSection, { type VisualAnalysisData } from './VisualIntelligenceSection';
import {
  ANALYSIS_DEPTHS,
  OUTPUT_FORMATS,
  WRITING_STYLES,
  type AnalysisPreferences,
} from './AnalysisStyleEngine';
import { downloadAnalysisAsResearchPdf } from '../utils/analysisPdfExporter';

export interface PaperAnalysisResultData {
  summary: string;
  researchArea: string;
  objective: string;
  methodology: string;
  studyDesign?: string;
  populationAndSetting?: string;
  measuresAndMaterials?: string;
  analysisApproach?: string;
  datasets: string;
  findings: string;
  resultsDetails?: string;
  implications?: string;
  limitations: string;
  validityAndBias?: string;
  contributions: string;
  futureWork: string;
  reproducibility?: string;
  candidateGaps: string[];
  researchQuestions: string[];
  evidence: Array<{ claim: string; quote: string; sourceLocation: string; confidence: 'low' | 'medium' | 'high' }>;
  overallConfidence: 'low' | 'medium' | 'high';
  evidenceLimits: string[];
  visualAnalysis?: VisualAnalysisData;
  analysisPreferences?: AnalysisPreferences;
}

type PaperReferenceMeta = {
  title?: string;
  authors?: string[];
  publicationYear?: number;
  venue?: string;
  source?: string;
  doi?: string;
  externalId?: string;
  publicationUrl?: string;
};

const sections: Array<[string, keyof PaperAnalysisResultData]> = [
  ['Research area', 'researchArea'], ['Objective', 'objective'], ['Overall methodology', 'methodology'],
  ['Study design', 'studyDesign'], ['Population and setting', 'populationAndSetting'],
  ['Measures and materials', 'measuresAndMaterials'], ['Analysis approach', 'analysisApproach'],
  ['Datasets', 'datasets'], ['Key findings', 'findings'], ['Results detail', 'resultsDetails'],
  ['Implications', 'implications'], ['Limitations', 'limitations'], ['Validity and bias', 'validityAndBias'],
  ['Contributions', 'contributions'], ['Future work', 'futureWork'], ['Reproducibility', 'reproducibility'],
];

function buildMarkdownBrief(analysis: PaperAnalysisResultData, title = 'Research Paper Analysis', paperMeta?: PaperReferenceMeta): string {
  const citation = paperMeta
    ? `${paperMeta.authors?.join('; ') || 'Author unavailable'} (${paperMeta.publicationYear || 'Year unavailable'}). ${paperMeta.title || title}.${paperMeta.venue ? ` ${paperMeta.venue}.` : ''}${paperMeta.doi ? ` DOI: ${paperMeta.doi}.` : ''}${paperMeta.source ? ` Source: ${paperMeta.source}.` : ''}${paperMeta.publicationUrl ? ` ${paperMeta.publicationUrl}` : ''}`
    : 'Selected paper citation metadata was not supplied.';
  const lines = [
    `# ${title}`,
    '',
    `**Overall Confidence:** ${analysis.overallConfidence}`,
    '',
    '## Summary',
    analysis.summary,
    '',
    ...sections.flatMap(([label, key]) => [
      `## ${label}`,
      (analysis[key] as string) || 'Not reported in the supplied text.',
      '',
    ]),
    '## Potential Research Gaps',
    ...analysis.candidateGaps.map((item) => `- ${item}`),
    '',
    '## Follow-Up Research Questions',
    ...analysis.researchQuestions.map((item) => `- ${item}`),
    '',
    '## Paper Reference',
    citation,
    '',
    '## Source Evidence',
    ...analysis.evidence.map((ev, index) => `- **Passage ${index + 1} — ${ev.claim}**\n  > "${ev.quote}"\n  - Reported location: ${ev.sourceLocation || 'Not identified'}\n  - Quote verification: exact text match against supplied paper text\n  - Model-reported confidence: ${ev.confidence}`),
    '',
    '## Evidence Limits',
    ...analysis.evidenceLimits.map((item) => `- ${item}`),
  ];
  return lines.join('\n');
}

export default function PaperAnalysisResult({
  analysis,
  paperId,
  analysisId,
  headers,
  paperMeta,
  onRegenerate,
  onModifyPreferences,
  onResetPreferences,
  regenerating = false,
}: {
  analysis: PaperAnalysisResultData;
  paperId?: string;
  analysisId?: string;
  headers?: Record<string, string>;
  paperMeta?: PaperReferenceMeta;
  onRegenerate?: () => void;
  onModifyPreferences?: () => void;
  onResetPreferences?: () => void;
  regenerating?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());

  const usedPrefs = analysis.analysisPreferences;
  const styleLabel = WRITING_STYLES.find((s) => s.id === usedPrefs?.writingStyle)?.label;
  const depthLabel = ANALYSIS_DEPTHS.find((d) => d.id === usedPrefs?.analysisDepth)?.label;
  const formatLabel = OUTPUT_FORMATS.find((f) => f.id === usedPrefs?.outputFormat)?.label;
  const referenceAuthors = paperMeta?.authors?.length
    ? paperMeta.authors.join('; ')
    : 'Author unavailable';
  const referenceYear = paperMeta?.publicationYear || 'Year unavailable';
  const referenceTitle = paperMeta?.title || 'Title unavailable';
  const rawDoi = paperMeta?.doi?.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  const doiUrl = rawDoi && /^10\.\d{4,9}\/\S+$/i.test(rawDoi) ? `https://doi.org/${encodeURI(rawDoi)}` : undefined;
  const sourceUrl = (() => {
    try {
      const url = new URL(paperMeta?.publicationUrl || '');
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
    } catch { return undefined; }
  })();

  const copyAnalysis = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownBrief(analysis, paperMeta?.title, paperMeta));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const downloadMarkdown = () => {
    const content = buildMarkdownBrief(analysis, paperMeta?.title, paperMeta);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (paperMeta?.title || 'paper-analysis').replace(/[^a-z0-9._-]+/gi, '_').slice(0, 72) || 'paper-analysis';
    link.href = url;
    link.download = `${safeName}_analysis.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const sectionAnim = (delay: number) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.1 },
          transition: { duration: 0.28, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div className="deep-analysis">
      <div className="deep-analysis-head">
        <div>
          <div className="section-kicker">GEMINI ANALYSIS · VERIFY AGAINST THE SOURCE</div>
          <h2>Research intelligence brief</h2>
          {usedPrefs && (
            <div className="ase-result-config" aria-label="Configuration used for this analysis">
              {styleLabel && <span>Style: {styleLabel}</span>}
              {depthLabel && <span>Depth: {depthLabel}</span>}
              {formatLabel && <span>Format: {formatLabel}</span>}
              {usedPrefs.customInstructions?.trim() && <span>Custom instructions applied</span>}
            </div>
          )}
        </div>
        <span className="confidence-pill">Confidence: {analysis.overallConfidence}</span>
      </div>

      <div className="ase-result-actions" role="toolbar" aria-label="Analysis actions">
        <button type="button" className="button secondary" onClick={() => void copyAnalysis()}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy Analysis'}
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => downloadAnalysisAsResearchPdf({ deepAnalysis: analysis, paper: paperMeta })}
        >
          <FileDown size={14} /> Export as PDF
        </button>
        <button type="button" className="button secondary" onClick={downloadMarkdown}>
          <Download size={14} /> Download Analysis
        </button>
        {onRegenerate && (
          <GlassPillButton onClick={onRegenerate} disabled={regenerating}>
            <RefreshCw size={14} /> {regenerating ? 'Regenerating…' : 'Regenerate Analysis'}
          </GlassPillButton>
        )}
        {onModifyPreferences && (
          <button type="button" className="button secondary" onClick={onModifyPreferences}>
            <SlidersHorizontal size={14} /> Modify Preferences
          </button>
        )}
        {onResetPreferences && (
          <button type="button" className="button secondary" onClick={onResetPreferences}>
            <RotateCcw size={14} /> Reset Configuration
          </button>
        )}
      </div>

      <motion.section className="deep-section" {...sectionAnim(0)}>
        <h3>Summary</h3>
        <p>{analysis.summary}</p>
      </motion.section>

      <motion.section className="deep-section" {...sectionAnim(0.05)}>
        <h3>Detailed study analysis</h3>
        <div className="deep-field-grid">
          {sections.map(([label, key]) => (
            <article key={key} id={`analysis-section-${key}`}>
              <strong>{label}</strong>
              <p>{(analysis[key] as string) || 'Not reported in the supplied text.'}</p>
            </article>
          ))}
        </div>
      </motion.section>

      <VisualIntelligenceSection visualAnalysis={analysis.visualAnalysis} paperId={paperId} analysisId={analysisId} headers={headers} />

      <motion.section className="deep-section" {...sectionAnim(0.08)}>
        <h3>Candidate research directions</h3>
        <div className="deep-columns">
          <div id="analysis-section-candidateGaps">
            <strong>Potential gaps</strong>
            <ul className="deep-bullets">
              {analysis.candidateGaps.map((item, index) => <li key={index}>{item}</li>)}
            </ul>
          </div>
          <div>
            <strong>Research questions</strong>
            <ul className="deep-bullets">
              {analysis.researchQuestions.map((item, index) => <li key={index}>{item}</li>)}
            </ul>
          </div>
        </div>
      </motion.section>

      <motion.section className="deep-section" {...sectionAnim(0.1)}>
        <h3>Source evidence</h3>
        {paperMeta && <div className="deep-evidence-reference" aria-live="polite">
          <div className="deep-evidence-reference-heading"><div className="deep-evidence-reference-kicker">CURRENT PAPER REFERENCE</div><span>Live from selected paper</span></div>
          <p className="deep-evidence-citation"><strong>{referenceAuthors} ({referenceYear}).</strong> <cite>{referenceTitle}</cite>{paperMeta.venue ? `. ${paperMeta.venue}.` : '.'}</p>
          <div className="deep-evidence-reference-meta">
            {paperMeta.source && <span><b>Source</b>{paperMeta.source}</span>}
            {paperMeta.venue && <span><b>Publication</b>{paperMeta.venue}</span>}
            {paperMeta.publicationYear && <span><b>Year</b>{paperMeta.publicationYear}</span>}
            {paperMeta.externalId && <span><b>Record ID</b>{paperMeta.externalId}</span>}
            {rawDoi && <span><b>DOI</b>{doiUrl ? <a href={doiUrl} target="_blank" rel="noreferrer">{rawDoi}</a> : rawDoi}</span>}
          </div>
          {sourceUrl && <a className="deep-evidence-source-link" href={sourceUrl} target="_blank" rel="noreferrer">Open original paper</a>}
        </div>}
        <p className="deep-evidence-provenance-note">Quoted passages are checked against the supplied paper text. Section or page locations and confidence are model-reported; confirm them in the original source.</p>
        {analysis.evidence.length ? analysis.evidence.map((item, index) => (
          <article className="deep-evidence" key={index}>
            <div className="deep-evidence-card-heading"><span>PASSAGE {String(index + 1).padStart(2, '0')}</span><span className="deep-evidence-verified"><Check size={12}/> Exact text match</span></div>
            <strong className="deep-evidence-claim">{item.claim}</strong>
            <blockquote>“{item.quote}”</blockquote>
            <div className="deep-evidence-details"><span><b>Reported location</b>{item.sourceLocation || 'Not identified in supplied text'}</span><span><b>Model confidence</b><span className={`deep-evidence-confidence is-${item.confidence}`}>{item.confidence}</span></span></div>
          </article>
        )) : <p>No direct quotations were returned; verify every statement against the paper.</p>}
      </motion.section>

      <motion.section className="deep-section" {...sectionAnim(0.12)}>
        <h3>Evidence limits</h3>
        <ul className="deep-bullets">
          {analysis.evidenceLimits.map((item, index) => <li key={index}>{item}</li>)}
        </ul>
        <small className="deep-caveat">AI generated. Candidate gaps are not proof of novelty; independently verify sources and claims.</small>
      </motion.section>
    </div>
  );
}
