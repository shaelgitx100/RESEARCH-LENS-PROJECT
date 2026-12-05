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
  customInstructions?: string;
}

export const DEFAULT_ANALYSIS_PREFERENCES: AnalysisPreferences = {
  writingStyle: 'standard',
  analysisDepth: 'balanced',
  outputFormat: 'structured_report',
  customInstructions: '',
};

export interface PaperAnalysisInput {
  title: string;
  authors: string[];
  abstract?: string;
  publicationYear?: number;
  venue?: string;
  sourceText: string;
  analysisPreferences?: AnalysisPreferences;
}
