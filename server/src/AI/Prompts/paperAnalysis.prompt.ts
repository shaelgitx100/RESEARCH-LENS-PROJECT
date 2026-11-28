import type { PaperAnalysisInput } from '../Types/paper.types.js';
import { truncateToTokenBudget } from '../Utils/tokenCounter.js';

export function buildPaperAnalysisPrompt(paper: PaperAnalysisInput): string {
  return [
    'Produce a detailed, critical, source-grounded research brief for the supplied academic paper. Return every requested field with specific, information-rich prose rather than a terse label or generic summary.',
    'Inspect the full supplied text and use section structure (abstract, methods, results, discussion, limitations, appendices) to distinguish what the authors report from your interpretation.',
    'For each field, state "Not reported in the supplied text." when the source does not provide the information. Do not infer sample sizes, settings, measures, statistics, causal claims, or citations.',
    'Describe methods as a reproducible sequence where possible: design, sample or corpus, recruitment/selection, setting, procedure, measures/materials, comparison conditions, analysis, and uncertainty. Include numerical results and denominators only when explicitly stated.',
    'Explain the strength and scope of findings, whether they answer the objective, and what the design cannot establish. Treat candidate gaps as tentative opportunities suggested by this paper, not proof of novelty.',
    'Every evidence quote must be a short verbatim span copied exactly from the supplied source text. Give a source section/page only when identifiable; otherwise say "Location not identified in supplied text."',
    'Do not use external knowledge to fill gaps or present interpretations as author claims.',
    '',
    `Paper metadata: ${JSON.stringify({ title: paper.title, authors: paper.authors, publicationYear: paper.publicationYear, venue: paper.venue, abstract: paper.abstract })}`,
    'Source text begins:',
    truncateToTokenBudget(paper.sourceText, 22_000),
    'Source text ends.',
  ].join('\n');
}
