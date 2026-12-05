import {
  DEFAULT_ANALYSIS_PREFERENCES,
  type AnalysisDepth,
  type OutputFormat,
  type PaperAnalysisInput,
  type WritingStyle,
} from '../Types/paper.types.js';
import { truncateToTokenBudget } from '../Utils/tokenCounter.js';

const WRITING_STYLE_DIRECTIVES: Record<WritingStyle, string> = {
  standard:
    'Writing Style — Standard: Deliver balanced, clear, and readable academic analysis. Explain essential research concepts cleanly without unnecessary jargon.',
  formal_academic:
    'Writing Style — Formal Academic: Use rigorous scholarly register, formal academic terminology, objective third-person phrasing, and precise sentence construction suitable for peer-reviewed papers and thesis work.',
  professional:
    'Writing Style — Professional: Write in polished, executive-grade technical prose. Be crisp, structured, and precise; omit filler or conversational phrasing.',
  detailed_analysis:
    'Writing Style — Detailed Analysis: Provide extensive explanations of key mechanisms, technical concepts, methodology steps, and how research objectives connect to empirical outcomes.',
  comprehensive_research:
    'Writing Style — Comprehensive Research: Conduct a deep, critical scholarly examination of the entire paper—evaluating theoretical framing, methodological assumptions, limitations, practical implications, and future directions.',
  simplified_explanation:
    'Writing Style — Simplified Explanation: Translate complex methodology and technical terminology into clear, accessible language suitable for students and newcomers while preserving strict scientific accuracy.',
};

const ANALYSIS_DEPTH_DIRECTIVES: Record<AnalysisDepth, string> = {
  concise:
    'Analysis Depth — Concise: Keep each field tight and high-signal (2–4 focused sentences per narrative field; 2–4 key items for arrays). Prioritize core takeaways.',
  balanced:
    'Analysis Depth — Balanced: Provide moderate, well-developed explanations (1–2 rich paragraphs per narrative field; 4–6 items for arrays) balancing clarity and academic substance.',
  extensive:
    'Analysis Depth — Extensive: Provide thorough, exhaustive analytical coverage (multi-paragraph explanations where supported by the text; 6–8 nuanced items for arrays, deep methodological/statistical inspection, and full supporting context).',
};

const OUTPUT_FORMAT_DIRECTIVES: Record<OutputFormat, string> = {
  structured_report:
    'Output Format — Structured Research Report: Organize each JSON field as a cohesive, clearly delineated report section with crisp topic sentences and logical progression.',
  executive_summary:
    'Output Format — Executive Summary: Lead every field with the headline takeaway first, emphasizing overarching goals, core methods, primary outcomes, and practical significance.',
  academic_review:
    'Output Format — Academic Review: Frame the analysis as a scholarly peer review—assessing novelty, significance, methodological rigor, strengths, and constructive weaknesses.',
  bullet_point:
    'Output Format — Bullet-Point Analysis: Format narrative fields using concise, scannable bullet points (prefixed with "• ") highlighting distinct insights, steps, and metrics.',
  section_by_section:
    'Output Format — Section-by-Section Analysis: Explicitly map findings and details back to the paper’s own section progression (Abstract, Introduction, Related Work, Methodology, Results, Discussion, Conclusion) wherever present.',
  critical_evaluation:
    'Output Format — Critical Evaluation: Foreground methodological reliability, hidden assumptions, threats to validity, potential biases, and evidentiary strength in every analytical field.',
  comparative_insights:
    'Output Format — Comparative Insights: Highlight conceptual and methodological relationships with broader research directions mentioned in the paper and identify open opportunities. NEVER invent comparisons with external papers not present in the supplied text.',
};

export function buildPaperAnalysisPrompt(paper: PaperAnalysisInput): string {
  const prefs = {
    ...DEFAULT_ANALYSIS_PREFERENCES,
    ...(paper.analysisPreferences || {}),
  };
  const custom = prefs.customInstructions?.trim();

  const lines = [
    'Act as a senior academic peer reviewer and research intelligence analyst. Produce a source-grounded research intelligence brief for the supplied paper tailored strictly to the requested Analysis Configuration.',
    '',
    'ANALYSIS CONFIGURATION:',
    `- ${WRITING_STYLE_DIRECTIVES[prefs.writingStyle]}`,
    `- ${ANALYSIS_DEPTH_DIRECTIVES[prefs.analysisDepth]}`,
    `- ${OUTPUT_FORMAT_DIRECTIVES[prefs.outputFormat]}`,
  ];

  if (custom) {
    lines.push(
      `- Advanced Custom Instructions from Researcher: "${custom}"`,
      '  (Honor these custom instructions in emphasis and focus, while NEVER overriding factual accuracy or source-grounding rules.)',
    );
  }

  lines.push(
    '',
    'CORE GROUNDING & INTEGRITY RULES:',
    '1. Inspect the entire supplied text (abstract, introduction, related work, methodology, experiments, results, ablations, discussion, limitations, and appendices).',
    '2. Strictly separate explicit author claims from your critical appraisal. Never use external knowledge to invent sample sizes, datasets, baselines, metrics, statistical significance, or citations.',
    '3. Preserve technical terminology and mathematical expressions accurately.',
    '4. If a detail is absent from the supplied text, state "Not reported in the supplied text." and explain what is missing.',
    '5. Every `evidence` item must contain a short, exact verbatim quote copied directly from the supplied text with an identifiable section/page reference (or "Location not identified in supplied text.").',
    '6. Frame `candidateGaps` and `researchQuestions` as hypotheses grounded in this paper’s limits—never present inferred gaps as verified facts.',
    '',
    'FIELD COVERAGE:',
    '- summary: Motivating problem, thesis, methodology, headline outcomes, and scholarly significance.',
    '- researchArea: Primary discipline, subfield, and intersecting domains.',
    '- objective: Research questions, hypotheses, or goals and the addressed literature gap.',
    '- methodology: End-to-end experimental/analytical pipeline, baselines, and controls.',
    '- studyDesign, populationAndSetting, measuresAndMaterials, analysisApproach: Study classification, sample/corpus details, instruments/metrics, and statistical/optimization procedures.',
    '- datasets, findings, resultsDetails: Benchmarks/splits, primary/secondary outcomes, and exact reported metrics/ablations/failure modes.',
    '- implications, limitations, validityAndBias, contributions, futureWork, reproducibility: Theoretical/practical impact, constraints, validity threats, concrete contributions, next steps, and replication disclosure.',
    '- candidateGaps & researchQuestions: Falsifiable candidate gaps and answerable follow-up questions.',
    '',
    `Paper metadata: ${JSON.stringify({ title: paper.title, authors: paper.authors, publicationYear: paper.publicationYear, venue: paper.venue, abstract: paper.abstract })}`,
    'Source text begins:',
    truncateToTokenBudget(paper.sourceText, 36_000),
    'Source text ends.',
  );

  return lines.join('\n');
}
