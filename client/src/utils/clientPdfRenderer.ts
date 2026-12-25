/**
 * Browser-side PDF page renderer powered by pdfjs-dist.
 * Provides a guaranteed visual rendering fallback on Vercel serverless
 * environments where native Node.js canvas bindings are unavailable.
 */

type PdfJsModule = typeof import('pdfjs-dist/build/pdf.mjs');
type PdfDocProxy = Awaited<ReturnType<PdfJsModule['getDocument']>['promise']>;

const pageDataUrlCache = new Map<string, string>();
const pdfDocPromiseCache = new Map<string, Promise<PdfDocProxy>>();
const serverRenderUnavailable = new Set<string>();
let pdfJsPromise: Promise<PdfJsModule> | null = null;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = (async () => {
      const [pdfjs, workerMod] = await Promise.all([
        import('pdfjs-dist/build/pdf.mjs'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      const workerUrl = workerMod.default;
      if (workerUrl) {
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      return pdfjs;
    })();
  }
  return pdfJsPromise;
}

async function getPdfDocument(
  paperId: string,
  headers?: Record<string, string>,
): Promise<PdfDocProxy> {
  const existing = pdfDocPromiseCache.get(paperId);
  if (existing) return existing;

  const promise = (async () => {
    const pdfjs = await loadPdfJs();
    const url = `/api/papers/${encodeURIComponent(paperId)}/file`;
    const task = pdfjs.getDocument({
      url,
      httpHeaders: headers ? { ...headers } : undefined,
      rangeChunkSize: 1024 * 1024, // 1 MB chunks stay well under Vercel's 4.5 MB limit
      disableAutoFetch: true,
      disableStream: true,
    });
    return task.promise;
  })();

  pdfDocPromiseCache.set(paperId, promise);
  promise.catch(() => {
    pdfDocPromiseCache.delete(paperId);
  });
  return promise;
}

/**
 * Render a single 1-indexed PDF page to a PNG data URL inside the browser.
 * Cached per (paperId, pageNumber) so repeated figures on the same page are instant.
 */
export async function renderPdfPageOnClient(
  paperId: string,
  pageNumber: number,
  headers?: Record<string, string>,
  desiredWidth = 1400,
): Promise<string | null> {
  if (typeof document === 'undefined' || !paperId || !Number.isInteger(pageNumber) || pageNumber < 1) {
    return null;
  }
  const cacheKey = `${paperId}:${pageNumber}`;
  const cached = pageDataUrlCache.get(cacheKey);
  if (cached) return cached;

  try {
    const doc = await getPdfDocument(paperId, headers);
    if (pageNumber > doc.numPages) return null;

    const page = await doc.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const safeDesired = Math.min(desiredWidth, typeof window !== 'undefined' && window.innerWidth < 640 ? 1050 : 1500);
    const scale = Math.max(0.75, Math.min(2.6, safeDesired / Math.max(1, baseViewport.width)));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    const dataUrl = canvas.toDataURL('image/png');
    page.cleanup();

    if (pageDataUrlCache.size > 40) {
      const oldestKey = pageDataUrlCache.keys().next().value;
      if (oldestKey) pageDataUrlCache.delete(oldestKey);
    }
    pageDataUrlCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (error) {
    console.warn(`Client PDF render failed for paper ${paperId} page ${pageNumber}:`, error);
    return null;
  }
}

/**
 * Fetch a rendered PDF page from the server if supported, automatically falling
 * back to browser-side pdfjs-dist rendering when server canvas rendering fails
 * (e.g. on Vercel serverless functions).
 */
export async function fetchOrRenderPdfPage(
  paperId: string,
  pageNumber: number,
  headers?: Record<string, string>,
): Promise<string | null> {
  if (!paperId || !Number.isInteger(pageNumber) || pageNumber < 1) return null;
  const cacheKey = `${paperId}:${pageNumber}`;
  const cached = pageDataUrlCache.get(cacheKey);
  if (cached) return cached;

  // Try server-side render first unless we already learned this server lacks canvas support.
  if (!serverRenderUnavailable.has('default') && headers) {
    try {
      const res = await fetch(
        `/api/papers/${encodeURIComponent(paperId)}/pages/${pageNumber}`,
        { headers },
      );
      if (res.ok) {
        const payload = (await res.json()) as { dataUrl?: string };
        if (payload.dataUrl) {
          pageDataUrlCache.set(cacheKey, payload.dataUrl);
          return payload.dataUrl;
        }
      } else if (res.status === 503 || res.status === 500 || res.status === 501) {
        serverRenderUnavailable.add('default');
      }
    } catch {
      // Fall through to browser-side renderer.
    }
  }

  return renderPdfPageOnClient(paperId, pageNumber, headers);
}
