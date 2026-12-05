import type { PaperAnalysisResultData } from '../components/PaperAnalysisResult';

export interface AnalysisHistoryItemForPdf {
  _id?: string;
  createdAt?: string;
  confidence?: string;
  aiModel?: string;
  aiProvider?: string;
  deepAnalysis?: PaperAnalysisResultData;
  paper?: {
    title?: string;
    authors?: string[];
    publicationYear?: number;
    venue?: string;
    fileName?: string;
    publicationUrl?: string;
  } | null;
}

type PdfFont = 'F1' | 'F2' | 'F3' | 'F4';
// F1 = Times-Roman, F2 = Times-Bold, F3 = Times-Italic, F4 = Helvetica-Bold

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_X = 54;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_Y = 736;
const BOTTOM_Y = 58;

function sanitizePdfText(input: string): string {
  return String(input || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, ' -- ')
    .replace(/\u2013/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, '|')
    .replace(/\u2026/g, '...')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim();
}

function escapePdfString(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLines(text: string, fontSize: number, maxWidth: number, isBold = false): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  const avgCharW = fontSize * (isBold ? 0.51 : 0.46);
  const maxChars = Math.max(20, Math.floor(maxWidth / avgCharW));
  const words = clean.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) {
      if (word.length <= maxChars) {
        line = word;
      } else {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
      }
    } else if (line.length + 1 + word.length <= maxChars) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

class AcademicPdfBuilder {
  private pages: string[][] = [[]];
  private y = TOP_Y;
  private readonly runningTitle: string;

  constructor(runningTitle: string) {
    this.runningTitle = sanitizePdfText(runningTitle).slice(0, 72);
  }

  private get current(): string[] {
    return this.pages[this.pages.length - 1];
  }

  private newPage() {
    this.pages.push([]);
    this.y = TOP_Y;
    this.drawRunningHeader();
  }

  private ensureSpace(height: number) {
    if (this.y - height < BOTTOM_Y) {
      this.newPage();
    }
  }

  private drawRunningHeader() {
    const label = escapePdfString(`RESEARCHLENS  |  ${this.runningTitle}`);
    this.current.push(
      `0.45 0.49 0.55 rg BT /F4 7.5 Tf ${MARGIN_X} 762 Td (${label}) Tj ET`,
      `0.82 0.85 0.89 RG 0.5 w ${MARGIN_X} 755 m ${PAGE_W - MARGIN_X} 755 l S`,
    );
  }

  addCenteredTitleBlock(
    title: string,
    authors: string,
    metaLine: string,
    badgeLine: string,
  ) {
    this.drawLine(755, 1.2, [0.12, 0.24, 0.34]);
    this.y = 736;

    const kicker = escapePdfString('RESEARCHLENS  |  ACADEMIC PAPER ANALYSIS');
    this.current.push(`0.14 0.45 0.56 rg BT /F4 8.5 Tf ${MARGIN_X} ${this.y} Td (${kicker}) Tj ET`);
    this.y -= 20;

    for (const line of wrapLines(title, 18, CONTENT_W, true)) {
      this.ensureSpace(24);
      this.current.push(
        `0.07 0.09 0.13 rg BT /F2 18 Tf ${MARGIN_X} ${this.y} Td (${escapePdfString(line)}) Tj ET`,
      );
      this.y -= 23;
    }

    this.y -= 4;
    for (const line of wrapLines(authors, 10.5, CONTENT_W)) {
      this.ensureSpace(15);
      this.current.push(
        `0.22 0.26 0.32 rg BT /F3 10.5 Tf ${MARGIN_X} ${this.y} Td (${escapePdfString(line)}) Tj ET`,
      );
      this.y -= 14;
    }

    for (const line of wrapLines(metaLine, 9.5, CONTENT_W)) {
      this.ensureSpace(14);
      this.current.push(
        `0.35 0.40 0.47 rg BT /F1 9.5 Tf ${MARGIN_X} ${this.y} Td (${escapePdfString(line)}) Tj ET`,
      );
      this.y -= 13;
    }

    this.y -= 2;
    this.current.push(
      `0.14 0.45 0.56 rg BT /F4 8 Tf ${MARGIN_X} ${this.y} Td (${escapePdfString(sanitizePdfText(badgeLine))}) Tj ET`,
    );
    this.y -= 12;
    this.drawLine(this.y, 0.8, [0.76, 0.80, 0.85]);
    this.y -= 18;
  }

  private drawLine(y: number, width: number, rgb: [number, number, number]) {
    this.current.push(
      `${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${width} w ${MARGIN_X} ${y} m ${PAGE_W - MARGIN_X} ${y} l S`,
    );
  }

  addSectionHeading(heading: string) {
    this.ensureSpace(34);
    this.y -= 6;
    this.current.push(
      `0.08 0.13 0.20 rg BT /F2 12.5 Tf ${MARGIN_X} ${this.y} Td (${escapePdfString(sanitizePdfText(heading))}) Tj ET`,
    );
    this.y -= 6;
    this.drawLine(this.y, 0.6, [0.80, 0.84, 0.88]);
    this.y -= 14;
  }

  addSubLabel(label: string) {
    this.ensureSpace(22);
    this.current.push(
      `0.14 0.38 0.52 rg BT /F4 8.5 Tf ${MARGIN_X} ${this.y} Td (${escapePdfString(sanitizePdfText(label).toUpperCase())}) Tj ET`,
    );
    this.y -= 13;
  }

  addSubField(label: string, value?: string) {
    const body = value?.trim() || 'Not reported in the supplied text.';
    const lines = wrapLines(body, 10, CONTENT_W);
    this.ensureSpace(16 + Math.min(lines.length, 3) * 14);
    this.addSubLabel(label);
    this.addParagraph(body, 10, 'F1', 14);
    this.y -= 4;
  }

  addParagraph(text: string, fontSize = 10.5, font: PdfFont = 'F1', lineHeight = 15, indent = 0) {
    const lines = wrapLines(text, fontSize, CONTENT_W - indent, font === 'F2' || font === 'F4');
    for (const line of lines) {
      this.ensureSpace(lineHeight);
      this.current.push(
        `0.12 0.15 0.19 rg BT /${font} ${fontSize} Tf ${MARGIN_X + indent} ${this.y} Td (${escapePdfString(line)}) Tj ET`,
      );
      this.y -= lineHeight;
    }
    this.y -= 4;
  }

  addBullets(items: string[], emptyFallback: string) {
    if (!items.length) {
      this.addParagraph(emptyFallback, 10, 'F3', 14);
      return;
    }
    for (const item of items) {
      const lines = wrapLines(item, 10, CONTENT_W - 16);
      lines.forEach((line, idx) => {
        this.ensureSpace(14);
        const prefix = idx === 0 ? '* ' : '  ';
        this.current.push(
          `0.12 0.15 0.19 rg BT /F1 10 Tf ${MARGIN_X + 10} ${this.y} Td (${escapePdfString(prefix + line)}) Tj ET`,
        );
        this.y -= 14;
      });
      this.y -= 3;
    }
  }

  addQuoteBlock(claim: string, quote: string, meta: string) {
    this.ensureSpace(44);
    this.addParagraph(claim, 10, 'F2', 14);
    const quoteLines = wrapLines(`"${quote}"`, 9.8, CONTENT_W - 18);
    const blockStart = this.y + 10;
    for (const line of quoteLines) {
      this.ensureSpace(13.5);
      this.current.push(
        `0.24 0.28 0.34 rg BT /F3 9.8 Tf ${MARGIN_X + 14} ${this.y} Td (${escapePdfString(line)}) Tj ET`,
      );
      this.y -= 13.5;
    }
    const blockEnd = this.y + 8;
    if (blockStart > blockEnd) {
      this.current.push(
        `0.14 0.55 0.68 RG 1.8 w ${MARGIN_X + 5} ${blockStart} m ${MARGIN_X + 5} ${blockEnd} l S`,
      );
    }
    this.current.push(
      `0.42 0.47 0.54 rg BT /F1 8.5 Tf ${MARGIN_X + 14} ${this.y} Td (${escapePdfString(sanitizePdfText(meta))}) Tj ET`,
    );
    this.y -= 15;
  }

  build(): Uint8Array {
    const total = this.pages.length;
    const finalizedStreams = this.pages.map((ops, index) => {
      const footerLeft = escapePdfString('Generated by ResearchLens  |  Verify all findings against the original source');
      const footerRight = escapePdfString(`Page ${index + 1} of ${total}`);
      return [
        ...ops,
        `0.82 0.85 0.89 RG 0.5 w ${MARGIN_X} 42 m ${PAGE_W - MARGIN_X} 42 l S`,
        `0.45 0.49 0.55 rg BT /F4 7.5 Tf ${MARGIN_X} 29 Td (${footerLeft}) Tj ET`,
        `0.45 0.49 0.55 rg BT /F4 7.5 Tf ${PAGE_W - MARGIN_X - 52} 29 Td (${footerRight}) Tj ET`,
      ].join('\n');
    });

    const objects: string[] = [];
    const addObj = (body: string) => {
      objects.push(body);
      return objects.length;
    };

    const f1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>');
    const f2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');
    const f3 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic >>');
    const f4 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

    const pagesPlaceholderIdx = objects.length;
    objects.push(''); // placeholder for /Pages

    const pageIds: number[] = [];
    for (const stream of finalizedStreams) {
      const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesPlaceholderIdx + 1} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R /F4 ${f4} 0 R >> >> /Contents ${contentId} 0 R >>`,
      );
      pageIds.push(pageId);
    }

    objects[pagesPlaceholderIdx] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesPlaceholderIdx + 1} 0 R >>`);

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    objects.forEach((body, index) => {
      offsets.push(pdf.length);
      pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });

    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    return new TextEncoder().encode(pdf);
  }
}

export function downloadAnalysisAsResearchPdf(item: AnalysisHistoryItemForPdf): void {
  const analysis = item.deepAnalysis;
  if (!analysis) return;

  const title = item.paper?.title || 'Research Paper Analysis';
  const authors = item.paper?.authors?.length ? item.paper.authors.join(', ') : 'Authors not specified';
  const year = item.paper?.publicationYear ? String(item.paper.publicationYear) : 'Year N/A';
  const venue = item.paper?.venue || 'Venue not specified';
  const analyzedDate = item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'Saved analysis';
  const confidence = (item.confidence || analysis.overallConfidence || 'medium').toUpperCase();
  const modelLabel = item.aiModel || 'Google Gemini';

  const doc = new AcademicPdfBuilder(title);
  doc.addCenteredTitleBlock(
    title,
    authors,
    `${venue} (${year})`,
    `CONFIDENCE: ${confidence}   |   ANALYZED: ${analyzedDate}   |   MODEL: ${modelLabel}`,
  );

  doc.addSectionHeading('1. Abstract & Executive Summary');
  doc.addParagraph(analysis.summary || 'Summary not available.');

  doc.addSectionHeading('2. Research Context & Objective');
  doc.addSubField('Research Area', analysis.researchArea);
  doc.addSubField('Objective & Hypothesis', analysis.objective);
  doc.addSubField('Key Contributions', analysis.contributions);

  doc.addSectionHeading('3. Methodology & Study Design');
  doc.addSubField('Overall Methodology', analysis.methodology);
  doc.addSubField('Study Design', analysis.studyDesign);
  doc.addSubField('Population & Setting', analysis.populationAndSetting);
  doc.addSubField('Measures & Materials', analysis.measuresAndMaterials);
  doc.addSubField('Analysis Approach', analysis.analysisApproach);

  doc.addSectionHeading('4. Datasets, Findings & Quantitative Results');
  doc.addSubField('Datasets & Benchmarks', analysis.datasets);
  doc.addSubField('Key Findings', analysis.findings);
  doc.addSubField('Results Detail', analysis.resultsDetails);

  doc.addSectionHeading('5. Critical Appraisal, Limitations & Reproducibility');
  doc.addSubField('Limitations', analysis.limitations);
  doc.addSubField('Validity & Bias Assessment', analysis.validityAndBias);
  doc.addSubField('Reproducibility', analysis.reproducibility);
  doc.addSubField('Implications', analysis.implications);
  doc.addSubField('Future Work', analysis.futureWork);

  if (analysis.visualAnalysis) {
    doc.addSectionHeading('6. Visual Intelligence (Figures & Tables)');
    doc.addParagraph(analysis.visualAnalysis.summary);
    if (analysis.visualAnalysis.figures?.length) {
      doc.addBullets(
        analysis.visualAnalysis.figures.map(
          (fig) => `${fig.figureNumber || fig.title} (p. ${fig.sourcePage ?? '?'}): ${fig.caption || fig.title} -- ${fig.interpretation?.explanation || ''}`,
        ),
        'No extracted figures.',
      );
    }
    if (analysis.visualAnalysis.tables?.length) {
      doc.addBullets(
        analysis.visualAnalysis.tables.map(
          (tbl) => `${tbl.tableNumber || tbl.title} (p. ${tbl.sourcePage ?? '?'}): ${tbl.caption || tbl.title} -- ${tbl.interpretation || ''}`,
        ),
        'No extracted tables.',
      );
    }
  }

  const nextSection = analysis.visualAnalysis ? 7 : 6;
  doc.addSectionHeading(`${nextSection}. Candidate Research Gaps & Follow-Up Questions`);
  doc.addSubLabel('Potential Research Gaps');
  doc.addBullets(analysis.candidateGaps || [], 'No candidate gaps identified.');
  doc.addSubLabel('Follow-Up Research Questions');
  doc.addBullets(analysis.researchQuestions || [], 'No follow-up research questions generated.');

  doc.addSectionHeading(`${nextSection + 1}. Source Evidence & Verbatim Quotations`);
  if (analysis.evidence?.length) {
    for (const ev of analysis.evidence) {
      doc.addQuoteBlock(
        ev.claim,
        ev.quote,
        `${ev.sourceLocation}  |  ${ev.confidence} confidence`,
      );
    }
  } else {
    doc.addParagraph('No direct quotations were recorded.', 10, 'F3');
  }

  doc.addSectionHeading(`${nextSection + 2}. Evidence Limits & Verification Note`);
  doc.addBullets(analysis.evidenceLimits || [], 'Independently verify all claims against the primary publication.');

  const bytes = doc.build();
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = title.replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 72) || 'paper-analysis';
  link.href = url;
  link.download = `${safeName}_research_analysis.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
