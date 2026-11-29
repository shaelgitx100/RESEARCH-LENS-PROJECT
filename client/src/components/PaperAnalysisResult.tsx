import VisualIntelligenceSection, { type VisualAnalysisData } from './VisualIntelligenceSection';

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
}

const sections: Array<[string, keyof PaperAnalysisResultData]> = [
  ['Research area', 'researchArea'], ['Objective', 'objective'], ['Overall methodology', 'methodology'],
  ['Study design', 'studyDesign'], ['Population and setting', 'populationAndSetting'],
  ['Measures and materials', 'measuresAndMaterials'], ['Analysis approach', 'analysisApproach'],
  ['Datasets', 'datasets'], ['Key findings', 'findings'], ['Results detail', 'resultsDetails'],
  ['Implications', 'implications'], ['Limitations', 'limitations'], ['Validity and bias', 'validityAndBias'],
  ['Contributions', 'contributions'], ['Future work', 'futureWork'], ['Reproducibility', 'reproducibility'],
];

export default function PaperAnalysisResult({
  analysis,
  paperId,
  headers,
}: {
  analysis: PaperAnalysisResultData;
  paperId?: string;
  headers?: Record<string, string>;
}) {
  return <div className="deep-analysis">
    <div className="deep-analysis-head"><div><div className="section-kicker">GEMINI ANALYSIS · VERIFY AGAINST THE SOURCE</div><h2>Research intelligence brief</h2></div><span className="confidence-pill">Confidence: {analysis.overallConfidence}</span></div>
    <section className="deep-section"><h3>Summary</h3><p>{analysis.summary}</p></section>
    <section className="deep-section"><h3>Detailed study analysis</h3><div className="deep-field-grid">{sections.map(([label, key])=><article key={key}><strong>{label}</strong><p>{analysis[key] as string || 'Not reported in the supplied text.'}</p></article>)}</div></section>
    <VisualIntelligenceSection visualAnalysis={analysis.visualAnalysis} paperId={paperId} headers={headers} />
    <section className="deep-section"><h3>Candidate research directions</h3><div className="deep-columns"><div><strong>Potential gaps</strong><ul className="deep-bullets">{analysis.candidateGaps.map((item,index)=><li key={index}>{item}</li>)}</ul></div><div><strong>Research questions</strong><ul className="deep-bullets">{analysis.researchQuestions.map((item,index)=><li key={index}>{item}</li>)}</ul></div></div></section>
    <section className="deep-section"><h3>Source evidence</h3>{analysis.evidence.length ? analysis.evidence.map((item,index)=><article className="deep-evidence" key={index}><strong>{item.claim}</strong><blockquote>“{item.quote}”</blockquote><small>{item.sourceLocation} · {item.confidence} confidence</small></article>) : <p>No direct quotations were returned; verify every statement against the paper.</p>}</section>
    <section className="deep-section"><h3>Evidence limits</h3><ul className="deep-bullets">{analysis.evidenceLimits.map((item,index)=><li key={index}>{item}</li>)}</ul><small className="deep-caveat">AI generated. Candidate gaps are not proof of novelty; independently verify sources and claims.</small></section>
  </div>;
}
