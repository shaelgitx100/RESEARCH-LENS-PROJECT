import { Type, type Schema } from '@google/genai';
import { z } from 'zod';

export const figureTypeValues = [
  'bar_chart',
  'line_graph',
  'pie_chart',
  'scatter_plot',
  'histogram',
  'box_plot',
  'roc_curve',
  'precision_recall_curve',
  'confusion_matrix',
  'heatmap',
  'performance_comparison',
  'statistical_plot',
  'research_workflow',
  'system_architecture',
  'model_architecture',
  'experimental_result',
  'mathematical_illustration',
  'other_scientific_figure',
] as const;

export const relatedSectionValues = [
  'Methodology Analysis',
  'Results and Findings',
  'Performance Evaluation',
  'Contributions and Novelty',
  'Limitations and Critical Evaluation',
  'Research Gap Intelligence',
] as const;

export const chartTypeValues = [
  'bar',
  'line',
  'scatter',
  'pie',
  'heatmap',
  'confusion_matrix',
  'box_plot',
  'roc',
  'none',
] as const;

export const visualFigureSchema = z.object({
  figureId: z.string().min(1).max(60),
  figureNumber: z.string().min(1).max(60),
  title: z.string().min(1).max(300),
  figureType: z.enum(figureTypeValues),
  caption: z.string().max(2000),
  sourcePage: z.number().int().min(1).max(500),
  imageRef: z.string().min(1).max(120),
  boundingBox: z.object({
    ymin: z.number().min(0).max(1000),
    xmin: z.number().min(0).max(1000),
    ymax: z.number().min(0).max(1000),
    xmax: z.number().min(0).max(1000),
  }).optional(),
  relatedSection: z.enum(relatedSectionValues),
  verificationStatus: z.enum(['verified_from_source', 'partially_readable', 'interpretation_only']),
  evidenceSource: z.enum(['native_pdf_visual', 'page_render', 'embedded_image', 'caption', 'surrounding_text']),
  researcherNotes: z.string().max(5000).optional(),
  interpretation: z.object({
    explanation: z.string().min(1).max(2500),
    variablesAndMetrics: z.array(z.string().min(1).max(300)).max(20),
    trendsAndPatterns: z.array(z.string().min(1).max(500)).max(12),
    comparisonsAndRelationships: z.array(z.string().min(1).max(500)).max(12),
    significantObservations: z.array(z.string().min(1).max(500)).max(12),
    researchImplications: z.string().min(1).max(1500),
    associatedMethodology: z.string().min(1).max(1500),
    confidence: z.enum(['low', 'medium', 'high']),
    limitations: z.string().min(1).max(1000),
  }),
  extractedData: z.object({
    available: z.boolean(),
    extractionMethod: z.string().min(1).max(300),
    chartType: z.enum(chartTypeValues),
    xAxisLabel: z.string().max(200).optional(),
    yAxisLabel: z.string().max(200).optional(),
    unit: z.string().max(100).optional(),
    seriesNames: z.array(z.string().max(120)).max(15).optional(),
    dataPoints: z.array(z.object({
      label: z.string().max(150),
      values: z.array(z.object({
        series: z.string().max(120),
        value: z.number(),
        source: z.enum(['visible_label', 'figure_caption', 'surrounding_text', 'visual_estimate']),
        estimated: z.boolean(),
      })).max(15),
    })).max(60).optional(),
  }),
});

export const visualTableSchema = z.object({
  tableId: z.string().min(1).max(60),
  tableNumber: z.string().min(1).max(60),
  title: z.string().min(1).max(300),
  caption: z.string().max(2000),
  sourcePage: z.number().int().min(1).max(500),
  headers: z.array(z.string().max(200)).max(30),
  rows: z.array(z.array(z.string().max(400)).max(30)).max(80),
  units: z.string().max(300),
  bestResults: z.array(z.string().max(400)).max(15),
  statisticalSignificance: z.string().max(800),
  experimentalConditions: z.string().max(1000),
  footnotes: z.string().max(1500),
  interpretation: z.string().min(1).max(2000),
  relatedSection: z.enum(relatedSectionValues),
  confidence: z.enum(['low', 'medium', 'high']),
});

export const visualAnalysisSchema = z.object({
  hasVisualElements: z.boolean(),
  summary: z.string().min(1).max(2500),
  figures: z.array(visualFigureSchema).max(24),
  tables: z.array(visualTableSchema).max(16),
  integratedFindings: z.array(z.object({
    visualRef: z.string().min(1).max(120),
    section: z.enum(relatedSectionValues),
    insight: z.string().min(1).max(800),
  })).max(24),
  limitations: z.array(z.string().min(1).max(500)).max(10),
});

export type VisualFigure = z.infer<typeof visualFigureSchema> & {
  imageDataUrl?: string;
  pageImageDataUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
};

export type VisualTable = z.infer<typeof visualTableSchema>;

export type VisualAnalysisResult = Omit<z.infer<typeof visualAnalysisSchema>, 'figures'> & {
  totalFigures: number;
  totalTables: number;
  totalCharts: number;
  totalDiagrams: number;
  figures: VisualFigure[];
  aiModel?: string;
};

export const visualAnalysisResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    hasVisualElements: { type: Type.BOOLEAN },
    summary: { type: Type.STRING },
    figures: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          figureId: { type: Type.STRING },
          figureNumber: { type: Type.STRING },
          title: { type: Type.STRING },
          figureType: { type: Type.STRING, enum: [...figureTypeValues] },
          caption: { type: Type.STRING },
          sourcePage: { type: Type.INTEGER },
          imageRef: { type: Type.STRING },
          boundingBox: {
            type: Type.OBJECT,
            properties: {
              ymin: { type: Type.INTEGER },
              xmin: { type: Type.INTEGER },
              ymax: { type: Type.INTEGER },
              xmax: { type: Type.INTEGER },
            },
            required: ['ymin', 'xmin', 'ymax', 'xmax'],
          },
          relatedSection: { type: Type.STRING, enum: [...relatedSectionValues] },
          verificationStatus: { type: Type.STRING, enum: ['verified_from_source', 'partially_readable', 'interpretation_only'] },
          evidenceSource: { type: Type.STRING, enum: ['native_pdf_visual', 'page_render', 'embedded_image', 'caption', 'surrounding_text'] },
          researcherNotes: { type: Type.STRING },
          interpretation: {
            type: Type.OBJECT,
            properties: {
              explanation: { type: Type.STRING },
              variablesAndMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
              trendsAndPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
              comparisonsAndRelationships: { type: Type.ARRAY, items: { type: Type.STRING } },
              significantObservations: { type: Type.ARRAY, items: { type: Type.STRING } },
              researchImplications: { type: Type.STRING },
              associatedMethodology: { type: Type.STRING },
              confidence: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
              limitations: { type: Type.STRING },
            },
            required: [
              'explanation',
              'variablesAndMetrics',
              'trendsAndPatterns',
              'comparisonsAndRelationships',
              'significantObservations',
              'researchImplications',
              'associatedMethodology',
              'confidence',
              'limitations',
            ],
          },
          extractedData: {
            type: Type.OBJECT,
            properties: {
              available: { type: Type.BOOLEAN },
              extractionMethod: { type: Type.STRING },
              chartType: { type: Type.STRING, enum: [...chartTypeValues] },
              xAxisLabel: { type: Type.STRING },
              yAxisLabel: { type: Type.STRING },
              unit: { type: Type.STRING },
              seriesNames: { type: Type.ARRAY, items: { type: Type.STRING } },
              dataPoints: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    values: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          series: { type: Type.STRING },
                          value: { type: Type.NUMBER },
                          source: { type: Type.STRING, enum: ['visible_label', 'figure_caption', 'surrounding_text', 'visual_estimate'] },
                          estimated: { type: Type.BOOLEAN },
                        },
                        required: ['series', 'value', 'source', 'estimated'],
                      },
                    },
                  },
                  required: ['label', 'values'],
                },
              },
            },
            required: ['available', 'extractionMethod', 'chartType'],
          },
        },
        required: [
          'figureId',
          'figureNumber',
          'title',
          'figureType',
          'caption',
          'sourcePage',
          'imageRef',
          'relatedSection',
          'verificationStatus',
          'evidenceSource',
          'interpretation',
          'extractedData',
        ],
      },
    },
    tables: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tableId: { type: Type.STRING },
          tableNumber: { type: Type.STRING },
          title: { type: Type.STRING },
          caption: { type: Type.STRING },
          sourcePage: { type: Type.INTEGER },
          headers: { type: Type.ARRAY, items: { type: Type.STRING } },
          rows: { type: Type.ARRAY, items: { type: Type.ARRAY, items: { type: Type.STRING } } },
          units: { type: Type.STRING },
          bestResults: { type: Type.ARRAY, items: { type: Type.STRING } },
          statisticalSignificance: { type: Type.STRING },
          experimentalConditions: { type: Type.STRING },
          footnotes: { type: Type.STRING },
          interpretation: { type: Type.STRING },
          relatedSection: { type: Type.STRING, enum: [...relatedSectionValues] },
          confidence: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
        },
        required: [
          'tableId',
          'tableNumber',
          'title',
          'caption',
          'sourcePage',
          'headers',
          'rows',
          'units',
          'bestResults',
          'statisticalSignificance',
          'experimentalConditions',
          'footnotes',
          'interpretation',
          'relatedSection',
          'confidence',
        ],
      },
    },
    integratedFindings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          visualRef: { type: Type.STRING },
          section: { type: Type.STRING, enum: [...relatedSectionValues] },
          insight: { type: Type.STRING },
        },
        required: ['visualRef', 'section', 'insight'],
      },
    },
    limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ['hasVisualElements', 'summary', 'figures', 'tables', 'integratedFindings', 'limitations'],
};
