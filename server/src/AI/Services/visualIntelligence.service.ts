import { getGeminiClient } from '../../Config/gemini.js';
import { createPdfParser } from '../../Utils/pdfParser.js';
import { generateWithGeminiFallback } from '../Clients/geminiRequest.js';
import { RESEARCH_ASSISTANT_SYSTEM_PROMPT } from '../Prompts/system.prompt.js';
import { parseStructuredResponse } from '../Utils/responseParser.js';
import {
  visualAnalysisResponseSchema,
  visualAnalysisSchema,
  type VisualAnalysisResult,
  type VisualFigure,
} from '../Types/visual.types.js';

interface ExtractedAsset {
  imageRef: string;
  pageNumber: number;
  kind: 'embedded' | 'page_render';
  dataUrl: string;
  mimeType: string;
  base64: string;
  width: number;
  height: number;
}

export type VisualProcessingStage = 'reading_pdf' | 'extracting_text' | 'detecting_visual_pages' | 'rendering_pages' | 'interpreting_with_gemini' | 'integrating_findings';
type StageReporter = (stage: VisualProcessingStage) => void | Promise<void>;

const VISUAL_KEYWORD_RE = /\b(fig(?:ure)?\.?\s*\d+|table\s*\d+|chart|graph|plot|diagram|architecture|workflow|confusion\s+matrix|roc\s+curve|heatmap|histogram|scatter)\b/i;
const MAX_PAGE_SCAN = process.env.VERCEL ? 80 : 160;
const MAX_RENDERED_PAGES = process.env.VERCEL ? 4 : 8;
const MAX_EMBEDDED_IMAGES = process.env.VERCEL ? 4 : 8;
const CHART_FIGURE_TYPES = new Set(['bar_chart', 'line_graph', 'pie_chart', 'scatter_plot', 'histogram', 'box_plot', 'roc_curve', 'precision_recall_curve', 'confusion_matrix', 'heatmap', 'performance_comparison', 'statistical_plot']);
const DIAGRAM_FIGURE_TYPES = new Set(['research_workflow', 'system_architecture', 'model_architecture']);

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl);
  if (match) return { mimeType: match[1], base64: match[2] };
  return { mimeType: 'image/png', base64: dataUrl };
}

function emptyVisualAnalysis(reason: string): VisualAnalysisResult {
  return {
    hasVisualElements: false,
    summary: reason,
    totalFigures: 0,
    totalTables: 0,
    totalCharts: 0,
    totalDiagrams: 0,
    figures: [],
    tables: [],
    integratedFindings: [],
    limitations: [reason],
  };
}

/**
 * Perform bounded page-level Gemini multimodal OCR for specific page numbers.
 * Preserves [Page N] markers and respects an explicit AbortSignal timeout.
 */
export async function extractPagesOcrWithGemini(
  pdfBuffer: Buffer,
  pageNumbers: number[],
  timeoutMs = 28_000,
): Promise<string> {
  if (!pdfBuffer || pdfBuffer.length === 0 || !pageNumbers.length) return '';
  const uniquePages = [...new Set(pageNumbers.filter((p) => Number.isInteger(p) && p >= 1))].slice(0, 6);
  if (!uniquePages.length) return '';

  const parts: Array<Record<string, unknown>> = [
    {
      text: 'Perform accurate verbatim OCR transcription of these academic paper pages. Output only the extracted plain text in natural reading order, keeping each [Page N] marker before its page text and preserving headings, paragraphs, abstracts, and table values. Do not summarize or invent text.',
    },
  ];

  let usedImages = false;
  let parser: Awaited<ReturnType<typeof createPdfParser>> | undefined;
  try {
    parser = await createPdfParser(pdfBuffer);
    const shots = await parser.getScreenshot({ partial: uniquePages, desiredWidth: 1000, imageDataUrl: true });
    for (const shot of shots.pages) {
      if (!shot.dataUrl) continue;
      const { mimeType, base64 } = parseDataUrl(shot.dataUrl);
      parts.push({ text: `[Page ${shot.pageNumber}]` });
      parts.push({ inlineData: { mimeType, data: base64 } });
      usedImages = true;
    }
  } catch {
    usedImages = false;
  } finally {
    if (parser) await parser.destroy().catch(() => {});
  }

  if (!usedImages) {
    if (pdfBuffer.length > 14 * 1024 * 1024) return '';
    parts.push({ inlineData: { mimeType: 'application/pdf', data: pdfBuffer.toString('base64') } });
  }

  const { result: response } = await generateWithGeminiFallback(
    (selectedModel) =>
      getGeminiClient().models.generateContent({
        model: selectedModel,
        contents: parts as any,
        config: {
          temperature: 0.1,
          maxOutputTokens: 8192,
          abortSignal: AbortSignal.timeout(timeoutMs),
        },
      }),
    { retryAttempts: 2, baseDelayMs: 300, maxBudgetMs: timeoutMs },
  );

  return (response.text || '').trim().slice(0, 200_000);
}

/**
 * Perform Gemini multimodal OCR on scanned PDFs that lack a selectable text layer.
 * Uses rendered page PNGs (or direct PDF inlineData fallback) so scanned papers can be analyzed.
 */
export async function extractScannedPdfTextWithGemini(pdfBuffer: Buffer): Promise<string> {
  if (!pdfBuffer || pdfBuffer.length === 0) return '';
  try {
    const parts: Array<Record<string, unknown>> = [
      {
        text: 'Perform accurate verbatim OCR transcription of this scanned academic paper. Output only the extracted plain text in natural reading order, preserving headings, paragraphs, abstracts, and table values. Do not summarize or invent text.',
      },
    ];

    let usedImages = false;
    let parser: Awaited<ReturnType<typeof createPdfParser>> | undefined;
    try {
      parser = await createPdfParser(pdfBuffer);
      const info = await parser.getInfo();
      const total = Math.max(1, Number((info as { total?: number }).total ?? 1));
      const maxPages = process.env.VERCEL ? 5 : 8;
      const pages = Array.from({ length: Math.min(total, maxPages) }, (_, i) => i + 1);
      const shots = await parser.getScreenshot({ partial: pages, desiredWidth: 1000, imageDataUrl: true });
      for (const shot of shots.pages) {
        if (!shot.dataUrl) continue;
        const { mimeType, base64 } = parseDataUrl(shot.dataUrl);
        parts.push({ text: `[Page ${shot.pageNumber}]` });
        parts.push({ inlineData: { mimeType, data: base64 } });
        usedImages = true;
      }
    } catch {
      usedImages = false;
    } finally {
      if (parser) await parser.destroy().catch(() => {});
    }

    if (!usedImages) {
      if (pdfBuffer.length > 8 * 1024 * 1024) return '';
      parts.push({ inlineData: { mimeType: 'application/pdf', data: pdfBuffer.toString('base64') } });
    }

    const { result: response } = await generateWithGeminiFallback((selectedModel) =>
      getGeminiClient().models.generateContent({
        model: selectedModel,
        contents: parts as any,
        config: {
          temperature: 0.1,
          maxOutputTokens: 8192,
        },
      }),
    );

    return (response.text || '').trim().slice(0, 500000);
  } catch (error) {
    console.error('Scanned PDF OCR failed:', error);
    return '';
  }
}

/** Render a single PDF page to a PNG data URL on demand. */
export async function renderPdfPageImage(pdfBuffer: Buffer, pageNumber: number): Promise<string | null> {
  const parser = await createPdfParser(pdfBuffer);
  try {
    const info = await parser.getInfo();
    const total = Number((info as { total?: number }).total ?? 0);
    if (pageNumber < 1 || (total > 0 && pageNumber > total)) return null;
    const shot = await parser.getScreenshot({ partial: [pageNumber], desiredWidth: 1200, imageDataUrl: true });
    return shot.pages[0]?.dataUrl ?? null;
  } finally {
    await parser.destroy();
  }
}

/** Extract visual assets (embedded images, page screenshots, and vector tables) from a PDF buffer. */
async function extractPdfVisualAssets(pdfBuffer: Buffer, reportStage?: StageReporter) {
  const parser = await createPdfParser(pdfBuffer);

  try {
    await reportStage?.('reading_pdf');
    const info = await parser.getInfo();
    const totalPages = Math.max(1, Number((info as { total?: number }).total ?? 1));
    const stride = Math.max(1, Math.ceil(totalPages / MAX_PAGE_SCAN));
    const scanPages = Array.from(new Set([
      ...Array.from({ length: Math.ceil(totalPages / stride) }, (_, index) => index * stride + 1),
      ...Array.from({ length: Math.min(totalPages, 12) }, (_, index) => index + 1),
    ])).filter((page) => page <= totalPages).sort((a, b) => a - b);
    await reportStage?.('extracting_text');
    const textResult = await parser.getText({ partial: scanPages });
    const pageTexts = new Map<number, string>();
    const candidatePageSet = new Set<number>();
    const pageScores = new Map<number, number>();

    for (const page of textResult.pages) {
      pageTexts.set(page.num, page.text);
      if (VISUAL_KEYWORD_RE.test(page.text)) {
        candidatePageSet.add(page.num);
        pageScores.set(page.num, (pageScores.get(page.num) || 0) + 4);
      }
    }

    for (let page = 1; page <= totalPages; page += Math.max(1, Math.floor(totalPages / 6))) {
      candidatePageSet.add(page);
      pageScores.set(page, (pageScores.get(page) || 0) + 1);
    }
    await reportStage?.('detecting_visual_pages');
    const candidateScanPages = [...candidatePageSet]
      .sort((a, b) => (pageScores.get(b) || 0) - (pageScores.get(a) || 0) || a - b)
      .slice(0, 24)
      .sort((a, b) => a - b);
    const imageResult = await parser.getImage({ partial: candidateScanPages, imageDataUrl: true, imageThreshold: 90 }).catch(() => ({ pages: [], total: 0 }));
    for (const pageImg of imageResult.pages) {
      if (pageImg.images.length > 0) {
        candidatePageSet.add(pageImg.pageNumber);
        pageScores.set(pageImg.pageNumber, (pageScores.get(pageImg.pageNumber) || 0) + 3 + pageImg.images.length);
      }
    }

    const tableResult = await parser.getTable({ partial: candidateScanPages }).catch(() => ({ pages: [], mergedTables: [], total: 0 }));
    const detectedTablesText: string[] = [];
    for (const pageTable of tableResult.pages) {
      if (pageTable.tables.length > 0) {
        candidatePageSet.add(pageTable.num);
        pageScores.set(pageTable.num, (pageScores.get(pageTable.num) || 0) + 3);
        pageTable.tables.forEach((tbl, idx) => {
          const preview = tbl.slice(0, 25).map((row) => row.join(' | ')).join('\n');
          detectedTablesText.push(`[Page ${pageTable.num}, Detected Grid Table ${idx + 1}]\n${preview}`);
        });
      }
    }

    const candidatePages = [...candidatePageSet]
      .sort((a, b) => (pageScores.get(b) || 0) - (pageScores.get(a) || 0) || a - b)
      .slice(0, MAX_RENDERED_PAGES)
      .sort((a, b) => a - b);
    await reportStage?.('rendering_pages');
    const screenshotResult = await parser.getScreenshot({
      partial: candidatePages,
      desiredWidth: 1600,
      imageDataUrl: true,
    }).catch(() => ({ pages: [], total: 0 }));

    const assets = new Map<string, ExtractedAsset>();

    for (const shot of screenshotResult.pages) {
      if (!shot.dataUrl) continue;
      const { mimeType, base64 } = parseDataUrl(shot.dataUrl);
      const imageRef = `page-${shot.pageNumber}`;
      assets.set(imageRef, {
        imageRef,
        pageNumber: shot.pageNumber,
        kind: 'page_render',
        dataUrl: shot.dataUrl,
        mimeType,
        base64,
        width: shot.width,
        height: shot.height,
      });
    }

    let embeddedCount = 0;
    for (const pageImg of imageResult.pages) {
      if (!candidatePages.includes(pageImg.pageNumber)) continue;
      for (let i = 0; i < pageImg.images.length && embeddedCount < MAX_EMBEDDED_IMAGES; i += 1) {
        const img = pageImg.images[i];
        if (!img.dataUrl || img.width < 90 || img.height < 90) continue;
        const { mimeType, base64 } = parseDataUrl(img.dataUrl);
        const imageRef = `img-p${pageImg.pageNumber}-${i + 1}`;
        assets.set(imageRef, {
          imageRef,
          pageNumber: pageImg.pageNumber,
          kind: 'embedded',
          dataUrl: img.dataUrl,
          mimeType,
          base64,
          width: img.width,
          height: img.height,
        });
        embeddedCount += 1;
      }
    }

    return { assets, pageTexts, candidatePages, detectedTablesText, totalPages, scanPages };
  } finally {
    await parser.destroy();
  }
}

function buildVisualPromptText(
  paperTitle: string,
  totalPages: number,
  candidatePages: number[],
  pageTexts: Map<number, string>,
  detectedTablesText: string[],
  assetList: ExtractedAsset[],
  fallbackText?: string,
  analysisContext?: string,
): string {
  const pageContext = candidatePages
    .map((p) => {
      const txt = (pageTexts.get(p) || '').trim().slice(0, 2200);
      return `--- PAGE ${p} TEXT ---\n${txt || '(No selectable text on this page; inspect the page image.)'}`;
    })
    .join('\n\n');

  const assetManifest = assetList
    .map((a) => `- ${a.imageRef} (page ${a.pageNumber}, ${a.kind}, ${a.width}x${a.height})`)
    .join('\n');

  return `Analyze the complete original PDF and the visual research evidence of "${paperTitle}". The attached application/pdf is the primary source and contains ${totalPages} pages. Inspect the entire PDF; high-resolution page images are supplemental samples for legibility.

INSTRUCTIONS:
1. Detect charts (bar, line, pie, scatter, histogram, box, ROC, precision-recall, confusion matrix, heatmap, performance comparisons), statistical plots, research/workflow diagrams, system/model architectures, experimental figures, and tables. Do not require a caption to recognize a visual.
2. Ignore decorative logos, headers, footers, and tiny icons. Preserve exact 1-based original PDF page numbers, figure/table numbering, and captions when readable. Deduplicate repeated references to the same visual; preserve distinct panels as one multi-panel figure when appropriate.
3. For each visual:
   - Use a matching manifest imageRef if available; otherwise set imageRef to page-<sourcePage> for the visual in the attached PDF.
   - Provide \`boundingBox\` (\`ymin\`, \`xmin\`, \`ymax\`, \`xmax\` normalized 0..1000 on \`sourcePage\`) tightly framing EVERY original chart, graph, diagram, or figure (including axis labels and legend, excluding surrounding body paragraphs). This boundingBox is essential so the original visual can be cropped cleanly from the source PDF page.
   - Include evidenceSource (native_pdf_visual, page_render, embedded_image, caption, surrounding_text), category/type, caption, title, and page.
   - Provide a complete structured interpretation covering what it represents, variables/metrics, trends/patterns, comparisons/relationships, significant observations, research implications, associated methodology, confidence, and limitations.
   - Connect it to the most relevant analysis section (\`relatedSection\`).
   - Identify axis labels/meaning, units, legends, series, variables, trends, comparisons, extrema, intersections, anomalies and research significance only when supported by the PDF. Distinguish correlation from causation.
   - Classify a chart from visual form even when exact values are unreadable. Set chartType to none only for a non-chart. Never invent numerical values. For every returned number, mark source as visible_label, figure_caption, surrounding_text, or visual_estimate and mark estimated=true only for visual estimates. If unclear, omit the value and state the limitation.
   - Compare the interpretation with caption and surrounding text; say whether the text supports, qualifies, or conflicts with the visual. Do not assert significance absent source evidence.
4. For each table, extract readable headers, rows, units, comparisons, significance notation, conditions and footnotes without altering source values.
5. If no meaningful visuals are found in the entire PDF, set hasVisualElements false and return empty visual arrays. If coverage was incomplete, state that explicitly.

ASSET MANIFEST:
${assetManifest || '(No extracted images)'}

${detectedTablesText.length ? `VECTOR TABLES DETECTED BY PARSER:\n${detectedTablesText.slice(0, 8).join('\n\n')}\n` : ''}

PAGE TEXT EXCERPTS:
${pageContext || (fallbackText || '').slice(0, 6000)}

PREVIOUS STRUCTURED PAPER ANALYSIS (cross-reference only; verify against the PDF):
${(analysisContext || '').slice(0, 10000) || '(No prior structured analysis available.)'}`;
}

/**
 * Run multimodal Visual Intelligence analysis on an uploaded PDF buffer.
 * Never throws on partial visual failures; callers receive a structured fallback if visual extraction fails.
 */
export async function analyzeVisualElements(
  pdfBuffer: Buffer | null | undefined,
  paperTitle: string,
  extractedText?: string,
  analysisContext?: string,
  reportStage?: StageReporter,
): Promise<VisualAnalysisResult> {
  if (!pdfBuffer || pdfBuffer.length === 0) {
    return emptyVisualAnalysis(
      'Original PDF binary is not stored for this record. Upload the PDF to enable visual figure and chart analysis.',
    );
  }

  try {
    const { assets, pageTexts, candidatePages, detectedTablesText, totalPages } = await extractPdfVisualAssets(pdfBuffer, reportStage);
    const assetList = [...assets.values()];

    const promptText = buildVisualPromptText(
      paperTitle,
      totalPages,
      candidatePages,
      pageTexts,
      detectedTablesText,
      assetList,
      extractedText,
      analysisContext,
    );

    const contents: Array<Record<string, unknown>> = [
      { text: promptText },
    ];
    if (pdfBuffer.length <= 12 * 1024 * 1024 || assetList.length === 0) {
      contents.push({ inlineData: { mimeType: 'application/pdf', data: pdfBuffer.toString('base64') } });
    }
    for (const asset of assetList) {
      contents.push({ text: `[Visual Asset: ${asset.imageRef} | Page ${asset.pageNumber} | ${asset.kind}]` });
      contents.push({ inlineData: { mimeType: asset.mimeType, data: asset.base64 } });
    }

    await reportStage?.('interpreting_with_gemini');
    const timeoutMs = process.env.VERCEL ? 42_000 : 60_000;
    const { result: response, model } = await generateWithGeminiFallback(
      (selectedModel) =>
        getGeminiClient().models.generateContent({
          model: selectedModel,
          contents: contents as any,
          config: {
            systemInstruction: RESEARCH_ASSISTANT_SYSTEM_PROMPT,
            responseMimeType: 'application/json',
            responseSchema: visualAnalysisResponseSchema,
            temperature: 0.15,
            maxOutputTokens: 8192,
            abortSignal: AbortSignal.timeout(timeoutMs),
          },
        }),
      {
        retryAttempts: process.env.VERCEL ? 2 : 3,
        baseDelayMs: 250,
        maxBudgetMs: process.env.VERCEL ? 46_000 : 90_000,
      },
    );

    const parsed = parseStructuredResponse(response.text, visualAnalysisSchema, 'visual intelligence analysis');
    await reportStage?.('integrating_findings');

    const hydratedFigures: VisualFigure[] = parsed.figures.map((fig) => {
      const matchedAsset = assets.get(fig.imageRef);
      const pageAsset = assets.get(`page-${fig.sourcePage}`);
      const primaryAsset = matchedAsset || pageAsset;

      return {
        ...fig,
        imageDataUrl: primaryAsset?.dataUrl,
        pageImageDataUrl: pageAsset?.dataUrl,
        imageWidth: primaryAsset?.width,
        imageHeight: primaryAsset?.height,
      };
    });

    const uniqueFigures = [...new Map(hydratedFigures.map((fig) => [
      `${fig.figureNumber.trim().toLowerCase()}|${fig.sourcePage}`,
      fig,
    ])).values()];
    const uniqueTables = [...new Map(parsed.tables.map((table) => [
      `${table.tableNumber.trim().toLowerCase()}|${table.sourcePage}`,
      table,
    ])).values()];

    const hasVisuals = uniqueFigures.length > 0 || uniqueTables.length > 0;

    return {
      ...parsed,
      hasVisualElements: hasVisuals,
      figures: uniqueFigures,
      tables: uniqueTables,
      totalFigures: uniqueFigures.length,
      totalTables: uniqueTables.length,
      totalCharts: uniqueFigures.filter((figure) => CHART_FIGURE_TYPES.has(figure.figureType)).length,
      totalDiagrams: uniqueFigures.filter((figure) => DIAGRAM_FIGURE_TYPES.has(figure.figureType)).length,
      aiModel: model,
    };
  } catch (error) {
    console.error('Visual intelligence analysis failed; continuing with text analysis.', error);
    return emptyVisualAnalysis(
      'Visual intelligence could not complete figure extraction for this PDF. Review the original PDF directly for charts and tables.',
    );
  }
}
