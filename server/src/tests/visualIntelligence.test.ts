import { describe, expect, it } from 'vitest';
import { analyzeVisualElements } from '../AI/Services/visualIntelligence.service.js';
import { visualAnalysisSchema } from '../AI/Types/visual.types.js';

describe('Visual Intelligence Module', () => {
  it('returns structured fallback when PDF binary is not provided', async () => {
    const result = await analyzeVisualElements(null, 'Sample Paper');
    expect(result.hasVisualElements).toBe(false);
    expect(result.totalFigures).toBe(0);
    expect(result.totalTables).toBe(0);
    expect(result.figures).toEqual([]);
    expect(result.tables).toEqual([]);
    expect(result.limitations.length).toBeGreaterThan(0);
  });

  it('validates structured visual analysis payload with extracted chart data and tables', () => {
    const sample = {
      hasVisualElements: true,
      summary: 'Detected 1 bar chart and 1 comparative table.',
      figures: [
        {
          figureId: 'fig-1',
          figureNumber: 'Figure 1',
          title: 'Model Accuracy Comparison',
          figureType: 'bar_chart',
          caption: 'Figure 1: Accuracy across benchmark datasets.',
          sourcePage: 4,
          imageRef: 'img-p4-1',
          relatedSection: 'Performance Evaluation',
          verificationStatus: 'verified_from_source',
          evidenceSource: 'native_pdf_visual',
          interpretation: {
            explanation: 'Compares F1 scores across three transformer baselines.',
            variablesAndMetrics: ['Model', 'F1 Score (%)'],
            trendsAndPatterns: ['Proposed model outperforms baselines by 3.2%.'],
            comparisonsAndRelationships: ['Proposed > RoBERTa > BERT'],
            significantObservations: ['Consistent gain on noisy subsets.'],
            researchImplications: 'Demonstrates robustness of domain pretraining.',
            associatedMethodology: '5-fold cross-validation on test split.',
            confidence: 'high',
            limitations: 'Standard deviation bars are not numerically labeled.',
          },
          extractedData: {
            available: true,
            extractionMethod: 'direct_labels_and_table',
            chartType: 'bar',
            xAxisLabel: 'Model',
            yAxisLabel: 'F1 Score',
            unit: '%',
            seriesNames: ['F1'],
            dataPoints: [
              { label: 'BERT', values: [{ series: 'F1', value: 84.2, source: 'visible_label', estimated: false }] },
              { label: 'Proposed', values: [{ series: 'F1', value: 87.4, source: 'surrounding_text', estimated: false }] },
            ],
          },
        },
      ],
      tables: [
        {
          tableId: 'tbl-1',
          tableNumber: 'Table 1',
          title: 'Dataset Statistics',
          caption: 'Table 1: Summary of evaluation corpora.',
          sourcePage: 3,
          headers: ['Dataset', 'Samples', 'Classes'],
          rows: [['Corpus A', '12,000', '4']],
          units: 'count',
          bestResults: ['Corpus A has highest class balance'],
          statisticalSignificance: 'Not applicable',
          experimentalConditions: 'Standard train/test split',
          footnotes: 'Counts reflect post-cleaning totals.',
          interpretation: 'Balanced multi-class benchmark.',
          relatedSection: 'Methodology Analysis',
          confidence: 'high',
        },
      ],
      integratedFindings: [
        {
          visualRef: 'Figure 1',
          section: 'Results and Findings',
          insight: 'Confirms a 3.2% F1 improvement over RoBERTa.',
        },
      ],
      limitations: ['Error bars in Figure 1 are visual only.'],
    };

    const parsed = visualAnalysisSchema.parse(sample);
    expect(parsed.figures).toHaveLength(1);
    expect(parsed.tables).toHaveLength(1);
    expect(parsed.figures[0].extractedData.available).toBe(true);
    expect(parsed.figures[0].evidenceSource).toBe('native_pdf_visual');
    expect(parsed.figures[0].extractedData.dataPoints?.[1].values[0].source).toBe('surrounding_text');
  });

  it('keeps a recognized box plot classified when values are not reliably readable', () => {
    const figure = {
      figureId: 'fig-box', figureNumber: 'Figure 2', title: 'Score distributions', figureType: 'box_plot',
      caption: 'Distribution by cohort', sourcePage: 6, imageRef: 'page-6', relatedSection: 'Results and Findings',
      verificationStatus: 'partially_readable', evidenceSource: 'page_render',
      interpretation: {
        explanation: 'The plot compares the distributions.', variablesAndMetrics: ['Score'], trendsAndPatterns: ['Cohort B median is higher'],
        comparisonsAndRelationships: [], significantObservations: [], researchImplications: 'Possible cohort difference.',
        associatedMethodology: 'Cohort comparison.', confidence: 'medium', limitations: 'Exact quartiles are unreadable.',
      },
      extractedData: { available: false, extractionMethod: 'Exact values are not reliably readable.', chartType: 'box_plot' },
    };
    expect(visualAnalysisSchema.shape.figures.element.parse(figure).extractedData.chartType).toBe('box_plot');
  });
});
