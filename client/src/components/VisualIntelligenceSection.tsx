import { useMemo, useState } from 'react';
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
  Maximize2,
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
import './visual-intelligence.css';

export interface VisualFigureData {
  figureId: string;
  figureNumber: string;
  title: string;
  figureType: string;
  caption: string;
  sourcePage: number;
  imageRef: string;
  relatedSection: string;
  verificationStatus: 'verified_from_source' | 'partially_readable' | 'interpretation_only';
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
      values: Array<{ series: string; value: number }>;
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
  hasVisualElements: boolean;
  summary: string;
  totalFigures: number;
  totalTables: number;
  figures: VisualFigureData[];
  tables: VisualTableData[];
  integratedFindings: Array<{ visualRef: string; section: string; insight: string }>;
  limitations: string[];
}

type VisualTab = 'gallery' | 'charts' | 'tables' | 'diagrams' | 'context';

const CHART_COLORS = ['#34d399', '#60a5fa', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185'];
const DIAGRAM_TYPES = new Set([
  'research_workflow',
  'system_architecture',
  'model_architecture',
  'mathematical_illustration',
]);

function formatFigureType(type: string): string {
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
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
  visualAnalysis,
  paperId,
  headers,
}: {
  visualAnalysis?: VisualAnalysisData;
  paperId?: string;
  headers?: Record<string, string>;
}) {
  const [activeTab, setActiveTab] = useState<VisualTab>('gallery');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string>('');
  const [lightbox, setLightbox] = useState<{ title: string; subtitle: string; src: string } | null>(null);
  const [loadingPage, setLoadingPage] = useState<number | null>(null);

  if (!visualAnalysis) return null;

  const figures = visualAnalysis.figures || [];
  const tables = visualAnalysis.tables || [];
  const charts = figures.filter((f) => !DIAGRAM_TYPES.has(f.figureType));
  const diagrams = figures.filter((f) => DIAGRAM_TYPES.has(f.figureType));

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
    if (fig.pageImageDataUrl) {
      setLightbox({
        title: `PDF Source Page ${fig.sourcePage}`,
        subtitle: `${fig.figureNumber} · ${fig.title}`,
        src: fig.pageImageDataUrl,
      });
      return;
    }
    if (!paperId || !headers) return;
    setLoadingPage(fig.sourcePage);
    try {
      const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/pages/${fig.sourcePage}`, { headers });
      if (!res.ok) return;
      const data = (await res.json()) as { dataUrl?: string };
      if (data.dataUrl) {
        setLightbox({
          title: `PDF Source Page ${fig.sourcePage}`,
          subtitle: `${fig.figureNumber} · ${fig.title}`,
          src: data.dataUrl,
        });
      }
    } finally {
      setLoadingPage(null);
    }
  };

  return (
    <section className="deep-section vi-section" aria-labelledby="visual-results-heading">
      <div className="vi-header">
        <div>
          <div className="section-kicker">VISUAL INTELLIGENCE · MULTIMODAL EVIDENCE</div>
          <h3 id="visual-results-heading">Visual Results and Figure Analysis</h3>
        </div>
        <div className="vi-header-stats">
          <span className="vi-stat-pill">
            <FileImage size={13} /> {figures.length} Figures
          </span>
          <span className="vi-stat-pill">
            <TableIcon size={13} /> {tables.length} Tables
          </span>
        </div>
      </div>

      <div className="vi-summary-banner">{visualAnalysis.summary}</div>

      {!visualAnalysis.hasVisualElements || (figures.length === 0 && tables.length === 0) ? (
        <div className="vi-empty">
          <FileImage size={18} />
          <span>No relevant figures or charts were detected in this paper.</span>
        </div>
      ) : (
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
            <div className="vi-gallery">
              {(activeTab === 'gallery' ? figures : diagrams).map((fig) => {
                const isExpanded = Boolean(expandedIds[fig.figureId]);
                return (
                  <article className="vi-card" key={fig.figureId}>
                    {fig.imageDataUrl && (
                      <div className="vi-card-media">
                        <span className="vi-media-badge">ORIGINAL FIGURE · P.{fig.sourcePage}</span>
                        <img src={fig.imageDataUrl} alt={`${fig.figureNumber}: ${fig.title}`} loading="lazy" />
                      </div>
                    )}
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
                        {fig.imageDataUrl && (
                          <button
                            type="button"
                            className="vi-btn"
                            onClick={() =>
                              setLightbox({
                                title: `${fig.figureNumber}: ${fig.title}`,
                                subtitle: `Original extracted figure · Page ${fig.sourcePage}`,
                                src: fig.imageDataUrl!,
                              })
                            }
                          >
                            <Maximize2 size={13} /> Enlarge
                          </button>
                        )}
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
                        <button type="button" className="vi-btn" onClick={() => void copyFigureAnalysis(fig)}>
                          {copiedId === fig.figureId ? <Check size={13} /> : <Copy size={13} />}
                          {copiedId === fig.figureId ? 'Copied' : 'Copy'}
                        </button>
                        {fig.imageDataUrl && (
                          <button
                            type="button"
                            className="vi-btn"
                            onClick={() => downloadDataUrl(fig.imageDataUrl!, `${fig.figureId}.png`)}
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
                            </span>
                          </div>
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
                      {fig.imageDataUrl ? (
                        <img
                          src={fig.imageDataUrl}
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
              <button type="button" className="vi-btn" onClick={() => setLightbox(null)} aria-label="Close preview">
                <X size={15} /> Close
              </button>
            </div>
            <img className="vi-lightbox-img" src={lightbox.src} alt={lightbox.title} />
          </div>
        </div>
      )}
    </section>
  );
}
