import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  GitBranch,
  Layers,
  MessageCircle,
  Maximize2,
  Save,
  Table as TableIcon,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchOrRenderPdfPage } from '../utils/clientPdfRenderer';
import './visual-intelligence.css';

export interface VisualFigureData {
  figureId: string;
  figureNumber: string;
  title: string;
  figureType: string;
  caption: string;
  sourcePage: number;
  imageRef: string;
  boundingBox?: { ymin: number; xmin: number; ymax: number; xmax: number };
  relatedSection: string;
  verificationStatus: 'verified_from_source' | 'partially_readable' | 'interpretation_only';
  evidenceSource: 'native_pdf_visual' | 'page_render' | 'embedded_image' | 'caption' | 'surrounding_text';
  researcherNotes?: string;
  imageDataUrl?: string;
  pageImageDataUrl?: string;
  interpretation: {
    explanation: string;
    variablesAndMetrics: string[];
    trendsAndPatterns: string[];
    comparisonsAndRelationships: string[];
    significantObservations: string[];
    researchImplications: string;
    associatedMethodology: string;
    confidence: 'low' | 'medium' | 'high';
    limitations: string;
  };
  extractedData: {
    available: boolean;
    extractionMethod: string;
    chartType: string;
    xAxisLabel?: string;
    yAxisLabel?: string;
    unit?: string;
    seriesNames?: string[];
    dataPoints?: Array<{
      label: string;
      values: Array<{ series: string; value: number; source: 'visible_label' | 'figure_caption' | 'surrounding_text' | 'visual_estimate'; estimated: boolean }>;
    }>;
  };
}

export interface VisualTableData {
  tableId: string;
  tableNumber: string;
  title: string;
  caption: string;
  sourcePage: number;
  headers: string[];
  rows: string[][];
  units: string;
  bestResults: string[];
  statisticalSignificance: string;
  experimentalConditions: string;
  footnotes: string;
  interpretation: string;
  relatedSection: string;
  confidence: 'low' | 'medium' | 'high';
}

export interface VisualAnalysisData {
  status?: 'processing' | 'complete' | 'failed';
  stage?: string;
  completedStages?: string[];
  sourceFingerprint?: string;
  promptVersion?: string;
  hasVisualElements: boolean;
  summary: string;
  totalFigures: number;
  totalTables: number;
  totalCharts?: number;
  totalDiagrams?: number;
  figures: VisualFigureData[];
  tables: VisualTableData[];
  integratedFindings: Array<{ visualRef: string; section: string; insight: string }>;
  limitations: string[];
}

type VisualTab = 'gallery' | 'charts' | 'tables' | 'diagrams' | 'context';
type FigureCategory = 'all' | 'performance' | 'statistical' | 'methodology' | 'architecture' | 'comparative' | 'scientific' | 'unclassified';

const CHART_COLORS = ['#34d399', '#60a5fa', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185'];
const DIAGRAM_TYPES = new Set([
  'research_workflow',
  'system_architecture',
  'model_architecture',
  'mathematical_illustration',
]);

function formatFigureType(type?: string | null): string {
  if (!type) return 'Not recorded';
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function categoryForFigure(figure: VisualFigureData): Exclude<FigureCategory, 'all'> {
  const type = figure.figureType;
  if (['bar_chart', 'line_graph', 'roc_curve', 'precision_recall_curve', 'performance_comparison'].includes(type)) return 'performance';
  if (['histogram', 'box_plot', 'scatter_plot', 'heatmap', 'confusion_matrix', 'statistical_plot'].includes(type)) return 'statistical';
  if (type === 'research_workflow') return 'methodology';
  if (['system_architecture', 'model_architecture'].includes(type)) return 'architecture';
  if (type === 'pie_chart') return 'comparative';
  if (['experimental_result', 'mathematical_illustration', 'other_scientific_figure'].includes(type)) return 'scientific';
  return 'unclassified';
}

function relatedSectionAnchor(section: string): string {
  const anchors: Record<string, string> = {
    'Methodology Analysis': 'methodology',
    'Results and Findings': 'findings',
    'Performance Evaluation': 'resultsDetails',
    'Contributions and Novelty': 'contributions',
    'Limitations and Critical Evaluation': 'limitations',
    'Research Gap Intelligence': 'candidateGaps',
  };
  return `analysis-section-${anchors[section] || 'findings'}`;
}

function buildRechartsRows(figure: VisualFigureData): { rows: Array<Record<string, string | number>>; series: string[] } {
  const pts = figure.extractedData.dataPoints || [];
  const seriesSet = new Set<string>(figure.extractedData.seriesNames || []);
  const rows = pts.map((pt) => {
    const row: Record<string, string | number> = { label: pt.label };
    for (const item of pt.values) {
      seriesSet.add(item.series);
      row[item.series] = item.value;
    }
    return row;
  });
  return { rows, series: [...seriesSet] };
}

async function cropFigureFromPage(
  sourceDataUrl: string,
  box: { ymin: number; xmin: number; ymax: number; xmax: number },
): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const x1 = Math.max(0, Math.min(1000, box.xmin));
  const y1 = Math.max(0, Math.min(1000, box.ymin));
  const x2 = Math.max(0, Math.min(1000, box.xmax));
  const y2 = Math.max(0, Math.min(1000, box.ymax));
  if (x2 - x1 < 40 || y2 - y1 < 40) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const padX = Math.round(img.naturalWidth * 0.012);
        const padY = Math.round(img.naturalHeight * 0.012);
        const sx = Math.max(0, Math.floor((x1 / 1000) * img.naturalWidth) - padX);
        const sy = Math.max(0, Math.floor((y1 / 1000) * img.naturalHeight) - padY);
        const ex = Math.min(img.naturalWidth, Math.ceil((x2 / 1000) * img.naturalWidth) + padX);
        const ey = Math.min(img.naturalHeight, Math.ceil((y2 / 1000) * img.naturalHeight) + padY);
        const sw = Math.max(1, ex - sx);
        const sh = Math.max(1, ey - sy);

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = sourceDataUrl;
  });
}

function ReconstructedChart({ figure }: { figure: VisualFigureData }) {
  const { rows, series } = useMemo(() => buildRechartsRows(figure), [figure]);
  if (!figure.extractedData.available || rows.length === 0 || series.length === 0) {
    return (
      <div className="vi-empty">
        Numerical values could not be reliably extracted from this figure. Refer to the original figure and textual interpretation.
      </div>
    );
  }

  const chartType = figure.extractedData.chartType;

  if (chartType === 'line' || chartType === 'roc') {
    return (
      <div className="vi-chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
            <XAxis dataKey="label" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
            <YAxis tick={{ fill: '#cbd5e1', fontSize: 11 }} />
            <Tooltip />
            <Legend />
            {series.map((s, idx) => (
              <Line key={s} type="monotone" dataKey={s} stroke={CHART_COLORS[idx % CHART_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === 'pie') {
    const firstSeries = series[0];
    return (
      <div className="vi-chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey={firstSeries} nameKey="label" cx="50%" cy="50%" outerRadius={85} label>
              {rows.map((_, idx) => (
                <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === 'scatter') {
    const firstSeries = series[0];
    return (
      <div className="vi-chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
            <XAxis dataKey="label" name={figure.extractedData.xAxisLabel || 'X'} tick={{ fill: '#cbd5e1', fontSize: 11 }} />
            <YAxis dataKey={firstSeries} name={figure.extractedData.yAxisLabel || firstSeries} tick={{ fill: '#cbd5e1', fontSize: 11 }} />
            <Tooltip />
            <Scatter name={firstSeries} data={rows} fill={CHART_COLORS[0]} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="vi-chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
          <XAxis dataKey="label" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
          <YAxis tick={{ fill: '#cbd5e1', fontSize: 11 }} />
          <Tooltip />
          <Legend />
          {series.map((s, idx) => (
            <Bar key={s} dataKey={s} fill={CHART_COLORS[idx % CHART_COLORS.length]} radius={[4, 4, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function VisualIntelligenceSection({
  visualAnalysis: initialVisualAnalysis,
  paperId,
  analysisId,
  headers,
}: {
  visualAnalysis?: VisualAnalysisData;
  paperId?: string;
  analysisId?: string;
  headers?: Record<string, string>;
}) {
  const [visualAnalysis, setVisualAnalysis] = useState(initialVisualAnalysis);
  const [activeTab, setActiveTab] = useState<VisualTab>('gallery');
  const [category, setCategory] = useState<FigureCategory>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string>('');
  const [lightbox, setLightbox] = useState<{ title: string; subtitle: string; src: string; figureIndex: number; zoom: number } | null>(null);
  const [loadingPage, setLoadingPage] = useState<number | null>(null);
  const [askingFigure, setAskingFigure] = useState('');
  const [savingNotesFor, setSavingNotesFor] = useState('');
  const [figureActionError, setFigureActionError] = useState('');
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const [followUpAnswers, setFollowUpAnswers] = useState<Record<string, string>>({});
  const [notesDrafts, setNotesDrafts] = useState<Record<string, string>>({});
  const [retryingVisual, setRetryingVisual] = useState(false);
  const [croppedFigures, setCroppedFigures] = useState<Record<string, string>>({});
  const [hydratingPages, setHydratingPages] = useState(false);

  useEffect(() => {
    let active = true;
    const figs = visualAnalysis?.figures || [];
    if (!figs.length) {
      setHydratingPages(false);
      return;
    }

    const hydrateAndCrop = async () => {
      const pageCache = new Map<number, string>();
      for (const f of figs) {
        if (f.pageImageDataUrl) pageCache.set(f.sourcePage, f.pageImageDataUrl);
      }

      const missingPages =
        paperId && headers
          ? [
              ...new Set(
                figs
                  .filter((f) => !f.imageDataUrl && !f.pageImageDataUrl && !pageCache.has(f.sourcePage))
                  .map((f) => f.sourcePage),
              ),
            ].slice(0, 12)
          : [];

      if (missingPages.length > 0 && paperId && headers) {
        setHydratingPages(true);
        await Promise.all(
          missingPages.map(async (pageNum) => {
            const dataUrl = await fetchOrRenderPdfPage(paperId, pageNum, headers);
            if (dataUrl) pageCache.set(pageNum, dataUrl);
          }),
        );
      }

      if (!active) return;

      const results = await Promise.all(
        figs.map(async (f) => {
          const pageImg = f.pageImageDataUrl || pageCache.get(f.sourcePage) || f.imageDataUrl;
          if (!pageImg) return null;
          if (f.boundingBox && (!f.imageDataUrl || f.imageDataUrl === f.pageImageDataUrl || f.imageRef.startsWith('page-'))) {
            const cropped = await cropFigureFromPage(pageImg, f.boundingBox);
            if (cropped) return [f.figureId, cropped] as const;
          }
          if (!f.imageDataUrl && pageImg) {
            return [f.figureId, pageImg] as const;
          }
          return null;
        }),
      );

      if (!active) return;
      const next: Record<string, string> = {};
      for (const entry of results) {
        if (entry) next[entry[0]] = entry[1];
      }
      if (Object.keys(next).length) {
        setCroppedFigures((prev) => ({ ...prev, ...next }));
      }
      setHydratingPages(false);
    };

    void hydrateAndCrop();
    return () => {
      active = false;
    };
  }, [visualAnalysis?.figures, paperId, headers]);

  useEffect(() => setVisualAnalysis(initialVisualAnalysis), [initialVisualAnalysis]);
  useEffect(() => {
    if (visualAnalysis?.status !== 'processing' || !paperId || !headers) return;
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const query = analysisId ? `?analysisId=${encodeURIComponent(analysisId)}` : '';
        const response = await fetch(`/api/papers/${encodeURIComponent(paperId)}/visual-analysis${query}`, { headers });
        if (response.ok) {
          const payload = await response.json() as { visualAnalysis?: VisualAnalysisData };
          if (!cancelled && payload.visualAnalysis) setVisualAnalysis(payload.visualAnalysis);
          if (!cancelled && payload.visualAnalysis?.status !== 'processing') return;
        }
      } catch { /* Keep polling while this analysis is active. */ }
      if (!cancelled) timer = window.setTimeout(() => void poll(), 2500);
    };
    timer = window.setTimeout(() => void poll(), 1500);
    return () => { cancelled = true; if (timer !== undefined) window.clearTimeout(timer); };
  }, [visualAnalysis?.status, paperId, analysisId, headers]);

  if (!visualAnalysis) return null;

  const figures = [...(visualAnalysis.figures || [])].sort((a, b) => a.sourcePage - b.sourcePage || a.figureNumber.localeCompare(b.figureNumber, undefined, { numeric: true }));
  const tables = visualAnalysis.tables || [];
  const charts = figures.filter((f) => !DIAGRAM_TYPES.has(f.figureType));
  const diagrams = figures.filter((f) => DIAGRAM_TYPES.has(f.figureType));
  const filteredFigures = category === 'all' ? figures : figures.filter((figure) => categoryForFigure(figure) === category);

  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const copyFigureAnalysis = async (fig: VisualFigureData) => {
    const text = [
      `${fig.figureNumber}: ${fig.title} (Page ${fig.sourcePage})`,
      `Caption: ${fig.caption}`,
      `Type: ${formatFigureType(fig.figureType)} | Related Section: ${fig.relatedSection} | Confidence: ${fig.interpretation.confidence}`,
      `Explanation: ${fig.interpretation.explanation}`,
      `Variables & Metrics: ${fig.interpretation.variablesAndMetrics.join(', ')}`,
      `Trends: ${fig.interpretation.trendsAndPatterns.join('; ')}`,
      `Observations: ${fig.interpretation.significantObservations.join('; ')}`,
      `Implications: ${fig.interpretation.researchImplications}`,
      `Limitations: ${fig.interpretation.limitations}`,
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopiedId(fig.figureId);
    window.setTimeout(() => setCopiedId(''), 1800);
  };

  const downloadDataUrl = (dataUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    link.click();
  };

  const downloadExtractedJson = (fig: VisualFigureData) => {
    const blob = new Blob([JSON.stringify(fig, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    downloadDataUrl(url, `${fig.figureId}-analysis.json`);
    URL.revokeObjectURL(url);
  };

  const inspectPdfPage = async (fig: VisualFigureData) => {
    const figureIndex = figures.findIndex((item) => item.figureId === fig.figureId);
    if (fig.pageImageDataUrl) {
      setLightbox({
        title: `PDF Source Page ${fig.sourcePage}`,
        subtitle: `${fig.figureNumber} · ${fig.title}`,
        src: fig.pageImageDataUrl,
        figureIndex,
        zoom: 1,
      });
      return;
    }
    if (!paperId) return;
    setLoadingPage(fig.sourcePage);
    try {
      const dataUrl = await fetchOrRenderPdfPage(paperId, fig.sourcePage, headers);
      if (dataUrl) {
        setLightbox({
          title: `PDF Source Page ${fig.sourcePage}`,
          subtitle: `${fig.figureNumber} · ${fig.title}`,
          src: dataUrl,
          figureIndex,
          zoom: 1,
        });
      }
    } finally {
      setLoadingPage(null);
    }
  };

  const showFigureAt = async (figureIndex: number) => {
    const figure = figures[figureIndex];
    if (!figure) return;
    const src = croppedFigures[figure.figureId] || figure.imageDataUrl || figure.pageImageDataUrl;
    if (src) {
      setLightbox({ title: `${figure.figureNumber}: ${figure.title}`, subtitle: `Original PDF · Page ${figure.sourcePage}`, src, figureIndex, zoom: 1 });
      return;
    }
    await inspectPdfPage(figure);
  };

  const askFigureQuestion = async (fig: VisualFigureData) => {
    const question = followUpDrafts[fig.figureId]?.trim();
    if (!question || !paperId || !analysisId || !headers) return;
    setAskingFigure(fig.figureId);
    setFigureActionError('');
    try {
      const response = await fetch(`/api/ai/papers/${encodeURIComponent(paperId)}/visual/${encodeURIComponent(fig.figureId)}/questions`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ analysisId, question }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not answer that figure question.');
      setFollowUpAnswers((current) => ({ ...current, [fig.figureId]: payload.answer }));
    } catch (error) {
      setFigureActionError(error instanceof Error ? error.message : 'Could not answer that figure question.');
    } finally { setAskingFigure(''); }
  };

  const saveFigureNotes = async (fig: VisualFigureData) => {
    if (!paperId || !analysisId || !headers) return;
    setSavingNotesFor(fig.figureId);
    setFigureActionError('');
    try {
      const response = await fetch(`/api/ai/papers/${encodeURIComponent(paperId)}/visual/${encodeURIComponent(fig.figureId)}/notes`, {
        method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysisId, notes: notesDrafts[fig.figureId] ?? fig.researcherNotes ?? '' }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not save figure notes.');
      setNotesDrafts((current) => ({ ...current, [fig.figureId]: payload.researcherNotes || '' }));
    } catch (error) {
      setFigureActionError(error instanceof Error ? error.message : 'Could not save figure notes.');
    } finally { setSavingNotesFor(''); }
  };

  const retryVisualAnalysis = async () => {
    if (!paperId || !analysisId || !headers) return;
    setRetryingVisual(true);
    setVisualAnalysis((current) => current ? { ...current, status: 'processing', stage: 'reading_pdf', summary: 'Retrying visual extraction from the source PDF…' } : current);
    try {
      const response = await fetch(`/api/ai/papers/${encodeURIComponent(paperId)}/visual`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ analysisId }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Visual analysis retry failed.');
      if (payload.visualAnalysis) setVisualAnalysis(payload.visualAnalysis);
    } catch (error) {
      setVisualAnalysis((current) => current ? { ...current, status: 'failed', summary: error instanceof Error ? error.message : 'Visual analysis retry failed.' } : current);
    } finally { setRetryingVisual(false); }
  };

  return (
    <section className="deep-section vi-section" aria-labelledby="visual-results-heading">
      <div className="vi-header">
        <div>
          <div className="section-kicker">VISUAL INTELLIGENCE · MULTIMODAL EVIDENCE</div>
          <h3 id="visual-results-heading">Visual Evidence &amp; Figure Intelligence</h3>
        </div>
        <div className="vi-header-stats">
          <span className="vi-stat-pill">
            <FileImage size={13} /> {figures.length} Figures
          </span>
          <span className="vi-stat-pill"><BarChart3 size={13} /> {visualAnalysis.totalCharts ?? charts.length} Charts</span>
          <span className="vi-stat-pill"><GitBranch size={13} /> {visualAnalysis.totalDiagrams ?? diagrams.length} Diagrams</span>
          <span className="vi-stat-pill">
            <TableIcon size={13} /> {tables.length} Tables
          </span>
        </div>
      </div>

      <div className="vi-summary-banner">{visualAnalysis.summary}</div>

      {visualAnalysis.status === 'processing' && (
        <div className="vi-processing" role="status" aria-live="polite">
          <strong>Visual analysis in progress</strong>
          <ol>{[
            ['reading_pdf', 'Reading PDF'], ['extracting_text', 'Extracting page text'],
            ['detecting_visual_pages', 'Detecting visual pages'], ['rendering_pages', 'Rendering high-resolution samples'],
            ['interpreting_with_gemini', 'Interpreting visuals with Gemini'], ['integrating_findings', 'Connecting to paper findings'],
          ].map(([stage, label]) => <li className={visualAnalysis.completedStages?.includes(stage) ? 'is-complete' : visualAnalysis.stage === stage ? 'is-current' : ''} key={stage}>{label}</li>)}</ol>
        </div>
      )}

      {visualAnalysis.status !== 'processing' && (!visualAnalysis.hasVisualElements || (figures.length === 0 && tables.length === 0)) ? (
        <div className="vi-empty">
          <FileImage size={18} />
          <span>{visualAnalysis.status === 'failed' ? 'Visual processing failed or reached its request limit. Existing text analysis remains available.' : 'No relevant visual elements were detected in the inspected PDF. Review the limitations before concluding none exist.'}</span>
          {analysisId && paperId && headers && <button type="button" className="vi-btn" disabled={retryingVisual} onClick={() => void retryVisualAnalysis()}>{retryingVisual ? 'Extracting…' : visualAnalysis.status === 'failed' ? 'Retry visual analysis' : 'Re-scan PDF visuals'}</button>}
        </div>
      ) : visualAnalysis.status !== 'processing' && (
        <>
          <div className="vi-tabs" role="tablist" aria-label="Visual intelligence views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'gallery'}
              className={'vi-tab' + (activeTab === 'gallery' ? ' is-active' : '')}
              onClick={() => setActiveTab('gallery')}
            >
              <Layers size={14} /> Figure Gallery ({figures.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'charts'}
              className={'vi-tab' + (activeTab === 'charts' ? ' is-active' : '')}
              onClick={() => setActiveTab('charts')}
            >
              <BarChart3 size={14} /> Charts & Reconstructions ({charts.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tables'}
              className={'vi-tab' + (activeTab === 'tables' ? ' is-active' : '')}
              onClick={() => setActiveTab('tables')}
            >
              <TableIcon size={14} /> Tables ({tables.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'diagrams'}
              className={'vi-tab' + (activeTab === 'diagrams' ? ' is-active' : '')}
              onClick={() => setActiveTab('diagrams')}
            >
              <GitBranch size={14} /> Architecture & Workflows ({diagrams.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'context'}
              className={'vi-tab' + (activeTab === 'context' ? ' is-active' : '')}
              onClick={() => setActiveTab('context')}
            >
              <ExternalLink size={14} /> Section Links ({visualAnalysis.integratedFindings.length})
            </button>
          </div>

          {(activeTab === 'gallery' || activeTab === 'diagrams') && (
            <>
            {activeTab === 'gallery' && <div className="vi-category-filter">
              <label htmlFor="vi-category-select">Visual category</label>
              <select id="vi-category-select" value={category} onChange={(event) => setCategory(event.target.value as FigureCategory)}>
                <option value="all">All figures · document order</option>
                <option value="performance">Experimental results &amp; performance charts</option>
                <option value="statistical">Statistical visualizations</option>
                <option value="methodology">Methodology &amp; workflow diagrams</option>
                <option value="architecture">System architecture &amp; frameworks</option>
                <option value="comparative">Comparative analysis charts</option>
                <option value="scientific">Scientific figures &amp; illustrations</option>
                <option value="unclassified">Unclassified visuals</option>
              </select>
            </div>}
            <div className="vi-gallery">
              {(activeTab === 'gallery' ? filteredFigures : diagrams).map((fig) => {
                const isExpanded = Boolean(expandedIds[fig.figureId]);
                const displayImageUrl = croppedFigures[fig.figureId] || fig.imageDataUrl;
                return (
                  <article className="vi-card" key={fig.figureId}>
                    {displayImageUrl && (
                      <div className="vi-card-media" onClick={() => void showFigureAt(figures.findIndex((item) => item.figureId === fig.figureId))} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void showFigureAt(figures.findIndex((item) => item.figureId === fig.figureId)); } }}>
                        <span className="vi-media-badge">
                          {croppedFigures[fig.figureId] ? `EXTRACTED VISUAL · P.${fig.sourcePage}` : `ORIGINAL FIGURE · P.${fig.sourcePage}`}
                        </span>
                        <img src={displayImageUrl} alt={`${fig.figureNumber}: ${fig.title}`} loading="lazy" />
                      </div>
                    )}
                    {!displayImageUrl && hydratingPages && (
                      <div className="vi-media-loading" role="status" aria-live="polite">
                        <span className="vi-media-shimmer" aria-hidden="true" />
                        <span>Rendering visual from page {fig.sourcePage}…</span>
                      </div>
                    )}
                    {!displayImageUrl && !hydratingPages && <button className="vi-source-preview" type="button" onClick={() => void inspectPdfPage(fig)} disabled={!paperId || loadingPage === fig.sourcePage} aria-label={`Open PDF source page ${fig.sourcePage}`}><Eye size={15}/>{loadingPage === fig.sourcePage ? 'Loading source page…' : `View original PDF page ${fig.sourcePage}`}</button>}
                    <div className="vi-card-body">
                      <div className="vi-card-meta">
                        <div className="vi-badges">
                          <span className="vi-badge">{fig.figureNumber}</span>
                          <span className="vi-badge">{formatFigureType(fig.figureType)}</span>
                          <span className={`vi-badge is-${fig.interpretation.confidence}`}>
                            {fig.interpretation.confidence} confidence
                          </span>
                        </div>
                        <span>Page {fig.sourcePage}</span>
                      </div>

                      <h4 className="vi-card-title">{fig.title}</h4>
                      {fig.caption && <p className="vi-caption">{fig.caption}</p>}
                      <p className="vi-explanation">{fig.interpretation.explanation}</p>

                      <div className="vi-actions">
                        <button type="button" className="vi-btn" onClick={() => toggleExpand(fig.figureId)}>
                          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          {isExpanded ? 'Hide details' : 'Full interpretation'}
                        </button>
                        <button type="button" className="vi-btn" disabled={loadingPage === fig.sourcePage} onClick={() => void showFigureAt(figures.findIndex((item) => item.figureId === fig.figureId))}><Maximize2 size={13}/>{fig.imageDataUrl ? 'Enlarge' : loadingPage === fig.sourcePage ? 'Loading…' : 'Open figure'}</button>
                        {(fig.pageImageDataUrl || (paperId && headers)) && (
                          <button
                            type="button"
                            className="vi-btn"
                            disabled={loadingPage === fig.sourcePage}
                            onClick={() => void inspectPdfPage(fig)}
                          >
                            <Eye size={13} /> {loadingPage === fig.sourcePage ? 'Loading…' : `PDF p.${fig.sourcePage}`}
                          </button>
                        )}
                        <button type="button" className="vi-btn" onClick={() => document.getElementById(relatedSectionAnchor(fig.relatedSection))?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><ExternalLink size={13}/> Related analysis</button>
                        <button type="button" className="vi-btn" onClick={() => void copyFigureAnalysis(fig)}>
                          {copiedId === fig.figureId ? <Check size={13} /> : <Copy size={13} />}
                          {copiedId === fig.figureId ? 'Copied' : 'Copy'}
                        </button>
                        {displayImageUrl && (
                          <button
                            type="button"
                            className="vi-btn"
                            onClick={() => downloadDataUrl(displayImageUrl, `${fig.figureId}.png`)}
                          >
                            <Download size={13} /> PNG
                          </button>
                        )}
                        <button type="button" className="vi-btn" onClick={() => downloadExtractedJson(fig)}>
                          <Download size={13} /> JSON
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="vi-details">
                          <div className="vi-detail-block">
                            <strong>Related section & verification</strong>
                            <span>
                              {fig.relatedSection} · Status: {formatFigureType(fig.verificationStatus)}
                              {' · Evidence: '}{formatFigureType(fig.evidenceSource)}
                            </span>
                          </div>
                          {fig.extractedData.dataPoints?.length ? <div className="vi-detail-block"><strong>Numerical evidence provenance</strong><ul>{fig.extractedData.dataPoints.flatMap((point) => point.values.map((value, idx) => <li key={`${point.label}-${idx}`}>{point.label} · {value.series}: {value.value}{value.estimated ? ' (estimated)' : ''} — {formatFigureType(value.source)}</li>))}</ul></div> : null}
                          {fig.interpretation.variablesAndMetrics.length > 0 && (
                            <div className="vi-detail-block">
                              <strong>Variables & metrics</strong>
                              <ul>
                                {fig.interpretation.variablesAndMetrics.map((v, idx) => (
                                  <li key={idx}>{v}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {fig.interpretation.trendsAndPatterns.length > 0 && (
                            <div className="vi-detail-block">
                              <strong>Trends & patterns</strong>
                              <ul>
                                {fig.interpretation.trendsAndPatterns.map((t, idx) => (
                                  <li key={idx}>{t}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {fig.interpretation.comparisonsAndRelationships.length > 0 && (
                            <div className="vi-detail-block">
                              <strong>Comparisons & relationships</strong>
                              <ul>
                                {fig.interpretation.comparisonsAndRelationships.map((c, idx) => (
                                  <li key={idx}>{c}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {fig.interpretation.significantObservations.length > 0 && (
                            <div className="vi-detail-block">
                              <strong>Significant observations</strong>
                              <ul>
                                {fig.interpretation.significantObservations.map((o, idx) => (
                                  <li key={idx}>{o}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <div className="vi-detail-block">
                            <strong>Associated methodology</strong>
                            <span>{fig.interpretation.associatedMethodology}</span>
                          </div>
                          <div className="vi-detail-block">
                            <strong>Research implications</strong>
                            <span>{fig.interpretation.researchImplications}</span>
                          </div>
                          <div className="vi-detail-block">
                            <strong>Confidence & limitations</strong>
                            <span>{fig.interpretation.limitations}</span>
                          </div>
                          <div className="vi-detail-block"><strong>Ask about this figure</strong><div className="vi-figure-followup"><input maxLength={1000} value={followUpDrafts[fig.figureId] || ''} placeholder="Ask about a trend or evidence source…" onChange={(event) => setFollowUpDrafts((current) => ({ ...current, [fig.figureId]: event.target.value }))} disabled={!analysisId || askingFigure === fig.figureId}/><button type="button" className="vi-btn" disabled={!analysisId || !followUpDrafts[fig.figureId]?.trim() || askingFigure === fig.figureId} onClick={() => void askFigureQuestion(fig)}><MessageCircle size={13}/>{askingFigure === fig.figureId ? 'Checking…' : 'Ask'}</button></div>{followUpAnswers[fig.figureId] && <p className="vi-explanation" role="status">{followUpAnswers[fig.figureId]}</p>}</div>
                          <div className="vi-detail-block"><strong>Research notes</strong><textarea maxLength={5000} value={notesDrafts[fig.figureId] ?? fig.researcherNotes ?? ''} placeholder="Researcher notes tied to this figure…" onChange={(event) => setNotesDrafts((current) => ({ ...current, [fig.figureId]: event.target.value }))} disabled={!analysisId || savingNotesFor === fig.figureId}/><button type="button" className="vi-btn" disabled={!analysisId || savingNotesFor === fig.figureId} onClick={() => void saveFigureNotes(fig)}><Save size={13}/>{savingNotesFor === fig.figureId ? 'Saving…' : 'Save notes'}</button>{figureActionError && <small role="alert">{figureActionError}</small>}</div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              {activeTab === 'diagrams' && diagrams.length === 0 && (
                <div className="vi-empty">No workflow or architecture diagrams were detected in this paper.</div>
              )}
            </div>
            </>
          )}

          {activeTab === 'charts' && (
            <div>
              {charts.length === 0 ? (
                <div className="vi-empty">No quantitative charts or plots were detected in this paper.</div>
              ) : (
                charts.map((fig) => (
                  <div className="vi-comparison-grid" key={fig.figureId}>
                    <div className="vi-pane">
                      <div className="vi-pane-head">
                        <span>ORIGINAL FIGURE · {fig.figureNumber}</span>
                        <span>Page {fig.sourcePage}</span>
                      </div>
                      {(croppedFigures[fig.figureId] || fig.imageDataUrl) ? (
                        <img
                          src={croppedFigures[fig.figureId] || fig.imageDataUrl}
                          alt={fig.title}
                          style={{ maxWidth: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 6 }}
                        />
                      ) : (
                        <div className="vi-empty">Original raster preview unavailable; inspect PDF page {fig.sourcePage}.</div>
                      )}
                      <small>{fig.caption || fig.title}</small>
                    </div>

                    <div className="vi-pane">
                      <div className="vi-pane-head">
                        <span className="vi-media-badge is-reconstructed" style={{ position: 'static' }}>
                          {fig.extractedData.available ? 'RECONSTRUCTED CHART' : 'TEXTUAL INTERPRETATION'}
                        </span>
                        <span>{fig.extractedData.extractionMethod}</span>
                      </div>
                      {fig.extractedData.available ? (
                        <ReconstructedChart figure={fig} />
                      ) : (
                        <p className="vi-explanation">{fig.interpretation.explanation}</p>
                      )}
                      {fig.extractedData.unit && <small>Units: {fig.extractedData.unit}</small>}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'tables' && (
            <div>
              {tables.length === 0 ? (
                <div className="vi-empty">No structured academic tables were detected in this paper.</div>
              ) : (
                tables.map((tbl) => (
                  <article className="vi-table-card" key={tbl.tableId}>
                    <div className="vi-card-meta">
                      <div className="vi-badges">
                        <span className="vi-badge">{tbl.tableNumber}</span>
                        <span className="vi-badge">{tbl.relatedSection}</span>
                        <span className={`vi-badge is-${tbl.confidence}`}>{tbl.confidence} confidence</span>
                      </div>
                      <span>Page {tbl.sourcePage}</span>
                    </div>
                    <h4 className="vi-card-title" style={{ marginTop: 8 }}>
                      {tbl.title}
                    </h4>
                    {tbl.caption && <p className="vi-caption">{tbl.caption}</p>}

                    {tbl.headers.length > 0 && (
                      <div className="vi-table-scroll">
                        <table className="vi-table">
                          <thead>
                            <tr>
                              {tbl.headers.map((h, idx) => (
                                <th key={idx}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {tbl.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx}>{cell}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <p className="vi-explanation">{tbl.interpretation}</p>
                    {tbl.bestResults.length > 0 && (
                      <div className="vi-detail-block" style={{ marginTop: 8 }}>
                        <strong>Best-performing results</strong>
                        <ul>
                          {tbl.bestResults.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {(tbl.units || tbl.statisticalSignificance || tbl.footnotes) && (
                      <div className="vi-detail-block" style={{ marginTop: 8 }}>
                        <small>
                          {tbl.units && <>Units: {tbl.units} · </>}
                          {tbl.statisticalSignificance && <>Significance: {tbl.statisticalSignificance} · </>}
                          {tbl.footnotes}
                        </small>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          )}

          {activeTab === 'context' && (
            <div className="vi-context-list">
              {visualAnalysis.integratedFindings.length === 0 ? (
                <div className="vi-empty">No cross-section visual links were generated.</div>
              ) : (
                visualAnalysis.integratedFindings.map((item, idx) => (
                  <article className="vi-context-card" key={idx}>
                    <div className="vi-badges" style={{ marginBottom: 6 }}>
                      <span className="vi-badge">{item.visualRef}</span>
                      <span className="vi-badge is-high">{item.section}</span>
                    </div>
                    <p className="vi-explanation">{item.insight}</p>
                  </article>
                ))
              )}
            </div>
          )}
        </>
      )}

      {lightbox && (
        <div className="vi-lightbox" role="dialog" aria-modal="true" onMouseDown={() => setLightbox(null)}>
          <div className="vi-lightbox-inner" onMouseDown={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <strong>{lightbox.title}</strong>
                <div style={{ fontSize: 12, opacity: 0.75 }}>{lightbox.subtitle}</div>
              </div>
              <div className="vi-lightbox-controls">
                <button type="button" className="vi-btn" aria-label="Previous figure" disabled={lightbox.figureIndex <= 0} onClick={() => void showFigureAt(lightbox.figureIndex - 1)}>‹</button>
                <button type="button" className="vi-btn" aria-label="Zoom out" onClick={() => setLightbox((current) => current ? { ...current, zoom: Math.max(0.5, current.zoom - 0.25) } : current)}>−</button>
                <span>{Math.round(lightbox.zoom * 100)}%</span>
                <button type="button" className="vi-btn" aria-label="Zoom in" onClick={() => setLightbox((current) => current ? { ...current, zoom: Math.min(3, current.zoom + 0.25) } : current)}>+</button>
                <button type="button" className="vi-btn" aria-label="Next figure" disabled={lightbox.figureIndex >= figures.length - 1} onClick={() => void showFigureAt(lightbox.figureIndex + 1)}>›</button>
                <button type="button" className="vi-btn" onClick={() => setLightbox(null)} aria-label="Close preview"><X size={15}/> Close</button>
              </div>
            </div>
            <img className="vi-lightbox-img" style={{ transform: `scale(${lightbox.zoom})` }} src={lightbox.src} alt={lightbox.title} />
          </div>
        </div>
      )}
    </section>
  );
}
