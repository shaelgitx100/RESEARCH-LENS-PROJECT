import { getGeminiClient } from '../../Config/gemini.js';
import { env } from '../../Config/env.js';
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

const VISUAL_KEYWORD_RE = /\b(fig(?:ure)?\.?\s*\d+|table\s*\d+|chart|graph|plot|diagram|architecture|workflow|confusion\s+matrix|roc\s+curve|heatmap|histogram|scatter)\b/i;
const MAX_CANDIDATE_PAGES = process.env.VERCEL ? 5 : 10;
const MAX_EMBEDDED_IMAGES = process.env.VERCEL ? 8 : 16;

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
    figures: [],
    tables: [],
    integratedFindings: [],
    limitations: [reason],
  };
}

/**
 * Perform Gemini multimodal OCR on scanned PDFs that lack a selectable text layer.
 * Uses rendered page PNGs (or direct PDF inlineData fallback) so scanned papers can be analyzed.
 */
export async function extractScannedPdfTextWithGemini(
  pdfBuffer: Buffer,
  options: { maxPages?: number; timeoutMs?: number; primaryModelOnly?: boolean } = {},
): Promise<string> {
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
      const maxPages = options.maxPages ?? (process.env.VERCEL ? 5 : 8);
      const pages = Array.from({ length: Math.min(total, maxPages) }, (_, i) => i + 1);
      const shots = await parser.getScreenshot({ partial: pages, desiredWidth: options.maxPages ? 850 : 1000, imageDataUrl: true });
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

    const { result: response } = await generateWithGeminiFallback(
      (selectedModel) => getGeminiClient().models.generateContent({
        model: selectedModel,
        contents: parts as any,
        config: {
          temperature: 0.1,
          maxOutputTokens: 8192,
          ...(options.timeoutMs ? { abortSignal: AbortSignal.timeout(options.timeoutMs) } : {}),
        },
      }),
      options.primaryModelOnly ? { retryAttempts: 1, modelPriority: env.geminiModels.slice(0, 1) } : undefined,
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
async function extractPdfVisualAssets(pdfBuffer: Buffer) {
  const parser = await createPdfParser(pdfBuffer);

  try {
    const textResult = await parser.getText();
    const totalPages = textResult.total || textResult.pages.length || 1;
    const pageTexts = new Map<number, string>();
    const candidatePageSet = new Set<number>();

    for (const page of textResult.pages) {
      pageTexts.set(page.num, page.text);
      if (VISUAL_KEYWORD_RE.test(page.text)) {
        candidatePageSet.add(page.num);
      }
    }

    const imageResult = await parser.getImage({ imageDataUrl: true, imageThreshold: 80 }).catch(() => ({ pages: [], total: 0 }));
    for (const pageImg of imageResult.pages) {
      if (pageImg.images.length > 0) candidatePageSet.add(pageImg.pageNumber);
    }

    const tableResult = await parser.getTable().catch(() => ({ pages: [], mergedTables: [], total: 0 }));
    const detectedTablesText: string[] = [];
    for (const pageTable of tableResult.pages) {
      if (pageTable.tables.length > 0) {
        candidatePageSet.add(pageTable.num);
        pageTable.tables.forEach((tbl, idx) => {
          const preview = tbl.slice(0, 25).map((row) => row.join(' | ')).join('\n');
          detectedTablesText.push(`[Page ${pageTable.num}, Detected Grid Table ${idx + 1}]\n${preview}`);
        });
      }
    }

    if (candidatePageSet.size === 0) {
      const limit = Math.min(totalPages, 6);
      for (let p = 1; p <= limit; p += 1) candidatePageSet.add(p);
    }

    const candidatePages = [...candidatePageSet].sort((a, b) => a - b).slice(0, MAX_CANDIDATE_PAGES);
    const screenshotResult = await parser.getScreenshot({
      partial: candidatePages,
      desiredWidth: 1050,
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

    return { assets, pageTexts, candidatePages, detectedTablesText, totalPages };
  } finally {
    await parser.destroy();
  }
}

function buildVisualPromptText(
  paperTitle: string,
  candidatePages: number[],
  pageTexts: Map<number, string>,
  detectedTablesText: string[],
  assetList: ExtractedAsset[],
  fallbackText?: string,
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

  return `You are analyzing the visual research evidence (figures, charts, graphs, diagrams, plots, and tables) of the academic paper titled: "${paperTitle}".

INSTRUCTIONS:
1. Inspect every attached page image and embedded figure image carefully.
2. Detect all meaningful academic visual elements: bar charts, line graphs, pie charts, scatter plots, histograms, ROC curves, precision-recall curves, confusion matrices, heatmaps, performance comparison charts, statistical plots, research workflow diagrams, system/model architecture diagrams, experimental result figures, mathematical illustrations, and tables.
3. Ignore decorative logos, page headers/footers, or tiny icons.
4. For each figure:
   - Assign the best matching \`imageRef\` from the Asset Manifest below (prefer the embedded imageRef if it shows that exact figure cleanly; otherwise use \`page-<sourcePage>\`).
   - Preserve the exact original \`figureNumber\`, \`caption\`, and \`sourcePage\`.
   - Provide a complete structured interpretation covering what it represents, variables/metrics, trends/patterns, comparisons/relationships, significant observations, research implications, associated methodology, confidence, and limitations.
   - Connect it to the most relevant analysis section (\`relatedSection\`).
   - CRITICAL ANTI-FABRICATION RULE: Only set \`extractedData.available = true\` and populate \`dataPoints\` if exact numerical values are explicitly readable from data labels, axis ticks, or accompanying tables in the source. If exact values cannot be reliably read from the image, set \`extractedData.available = false\`, \`chartType: "none"\`, and explain why in \`extractionMethod\`. NEVER guess or fabricate numbers.
5. For each table:
   - Extract headers, rows, units, best-performing results, statistical significance markers, experimental conditions, footnotes, and a concise interpretation without altering original values.
6. If NO meaningful figures, charts, diagrams, or tables exist, set \`hasVisualElements: false\` and return empty \`figures\` and \`tables\` arrays.

ASSET MANIFEST:
${assetManifest || '(No extracted images)'}

${detectedTablesText.length ? `VECTOR TABLES DETECTED BY PARSER:\n${detectedTablesText.slice(0, 8).join('\n\n')}\n` : ''}

PAGE TEXT EXCERPTS:
${pageContext || (fallbackText || '').slice(0, 6000)}`;
}

/**
 * Run multimodal Visual Intelligence analysis on an uploaded PDF buffer.
 * Never throws on partial visual failures; callers receive a structured fallback if visual extraction fails.
 */
export async function analyzeVisualElements(
  pdfBuffer: Buffer | null | undefined,
  paperTitle: string,
  extractedText?: string,
): Promise<VisualAnalysisResult> {
  if (!pdfBuffer || pdfBuffer.length === 0) {
    return emptyVisualAnalysis(
      'Original PDF binary is not stored for this record. Upload the PDF to enable visual figure and chart analysis.',
    );
  }

  try {
    const { assets, pageTexts, candidatePages, detectedTablesText } = await extractPdfVisualAssets(pdfBuffer);
    const assetList = [...assets.values()];

    if (assetList.length === 0) {
      return emptyVisualAnalysis('No extractable pages or visual assets were found in this PDF.');
    }

    const promptText = buildVisualPromptText(
      paperTitle,
      candidatePages,
      pageTexts,
      detectedTablesText,
      assetList,
      extractedText,
    );

    const contents: Array<Record<string, unknown>> = [{ text: promptText }];
    for (const asset of assetList) {
      contents.push({ text: `[Visual Asset: ${asset.imageRef} | Page ${asset.pageNumber} | ${asset.kind}]` });
      contents.push({ inlineData: { mimeType: asset.mimeType, data: asset.base64 } });
    }

    const { result: response, model } = await generateWithGeminiFallback((selectedModel) =>
      getGeminiClient().models.generateContent({
        model: selectedModel,
        contents: contents as any,
        config: {
          systemInstruction: RESEARCH_ASSISTANT_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: visualAnalysisResponseSchema,
          temperature: 0.15,
          maxOutputTokens: 8192,
        },
      }),
    );

    const parsed = parseStructuredResponse(response.text, visualAnalysisSchema, 'visual intelligence analysis');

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

    const hasVisuals = parsed.hasVisualElements && (hydratedFigures.length > 0 || parsed.tables.length > 0);

    return {
      ...parsed,
      hasVisualElements: hasVisuals,
      figures: hydratedFigures,
      totalFigures: hydratedFigures.length,
      totalTables: parsed.tables.length,
      aiModel: model,
    };
  } catch (error) {
    console.error('Visual intelligence analysis failed; continuing with text analysis.', error);
    return emptyVisualAnalysis(
      'Visual intelligence could not complete figure extraction for this PDF. Review the original PDF directly for charts and tables.',
    );
  }
}
