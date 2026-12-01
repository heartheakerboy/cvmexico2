/**
 * Client-side PDF text extraction utility using pdfjs-dist.
 * Runs completely in the browser for speed, privacy, and zero server overhead.
 *
 * Robustness notes (Dec 2026, ATS upload bug):
 * - The worker is configured with the documented pdf.js + Vite pattern
 *   (`new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url)`), so
 *   the worker file is resolved relative to the built chunk. The previous
 *   dynamic `?url` import is fragile in SSR/bundled builds, and its CDN
 *   fallback pinned a stale worker version (4.10.38) while the installed
 *   pdfjs-dist is 6.1.200.
 * - If the worker attempt fails OR finds no readable text, we retry once on
 *   the main thread (pdf.js "fake worker") by importing the worker module
 *   in-page. A broken/blocked worker asset must never make a valid text PDF
 *   look unreadable.
 * - If both text attempts find no readable text (image-only / scanned PDF —
 *   including the JPEG-based PDFs CVAI itself downloads via html2canvas),
 *   we fall back to OCR: pages are rendered to images and read with
 *   tesseract.js (Spanish + English). OCR is lazy-loaded only on this path,
 *   so text PDFs pay no extra cost. Only if OCR also finds no readable text
 *   do we show the "no legible text" error.
 * - Fonts without a ToUnicode map yield raw glyph codes (control
 *   characters); those are stripped and treated as unreadable instead of
 *   being analysed as garbage.
 */

export interface PdfExtractionResult {
  text: string;
  numPages: number;
  wordCount: number;
  characterCount: number;
  /** True when the text came from the OCR fallback (image-only PDF). */
  ocrUsed: boolean;
}

/**
 * Progress updates while the OCR fallback is running. Text PDFs never emit
 * these — the callback only fires for image-only / scanned PDFs.
 */
export interface PdfOcrProgress {
  ocr: true;
  /** 1-based page currently being recognised (0 while preparing). */
  page: number;
  totalPages: number;
  /** 0..1 overall OCR progress (includes model/language download). */
  progress: number;
  /** Short Spanish status line for the UI. */
  message: string;
}

// Must match the pdfjs-dist version in package.json.
const PDFJS_VERSION_FALLBACK = "6.1.200";

const NO_READABLE_TEXT_ERROR =
  "No se pudo extraer texto legible del PDF. Es posible que sea una imagen escaneada o un archivo protegido. Prueba con la versión en Word (.docx) o pega el texto manualmente.";

// Control characters emitted by pdf.js when a font has no ToUnicode map
// (subsetted / custom-encoded fonts): raw glyph codes, not readable text.
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function stripControlChars(text: string): string {
  return text.replace(CONTROL_CHARS_RE, "");
}

function hasReadableText(text: string): boolean {
  // Require at least one Unicode letter: a "text layer" made only of
  // digits/punctuation (or pure control chars) is not an analysable CV.
  return /[\p{L}]/u.test(stripControlChars(text));
}

function isPasswordError(err: unknown): boolean {
  return (err as { name?: string } | null)?.name === "PasswordException";
}

function isInvalidPdfError(err: unknown): boolean {
  return (err as { name?: string } | null)?.name === "InvalidPDFException";
}

function resolveWorkerUrl(pdfjs: typeof import("pdfjs-dist")): string {
  try {
    return new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
  } catch {
    const version = pdfjs.version || PDFJS_VERSION_FALLBACK;
    return `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
  }
}

async function enableMainThreadWorker(
  pdfjs: typeof import("pdfjs-dist"),
  workerUrl: string,
): Promise<void> {
  // Importing the worker module on the main thread sets
  // `globalThis.pdfjsWorker`, which makes pdf.js run later getDocument()
  // calls on its main-thread ("fake") worker instead of a Web Worker.
  const candidates = [
    workerUrl,
    `https://unpkg.com/pdfjs-dist@${pdfjs.version || PDFJS_VERSION_FALLBACK}/build/pdf.worker.min.mjs`,
  ];
  for (const url of candidates) {
    try {
      await import(/* @vite-ignore */ url);
      return;
    } catch {
      // Try the next candidate.
    }
  }
}

interface RawExtraction {
  text: string;
  numPages: number;
}

async function extractOnce(
  pdfjs: typeof import("pdfjs-dist"),
  data: Uint8Array,
): Promise<RawExtraction> {
  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
  });

  try {
    const doc = await loadingTask.promise;
    const numPages = doc.numPages;

    if (numPages === 0) {
      throw new Error("El archivo PDF no contiene páginas legibles.");
    }

    const pageTexts: string[] = [];

    for (let i = 1; i <= numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let lastY: number | null = null;
      let pageStr = "";

      for (const item of content.items as any[]) {
        if (!("str" in item)) continue;
        const str = item.str;
        if (!str) continue;

        // Detect line break when vertical position changes significantly
        if (lastY !== null && Math.abs(item.transform[5] - lastY) > 4) {
          pageStr += "\n";
        } else if (pageStr.length > 0 && !pageStr.endsWith(" ") && !pageStr.endsWith("\n")) {
          pageStr += " ";
        }

        pageStr += str;
        lastY = item.transform[5];
      }

      if (pageStr.trim()) {
        pageTexts.push(pageStr.trim());
      }
    }

    return { text: pageTexts.join("\n\n"), numPages };
  } finally {
    // Free document resources before a possible retry (or after success).
    await loadingTask.destroy().catch(() => undefined);
  }
}

// OCR fallback limits: CVs are usually 1-2 pages; 3 pages bounds the wait
// (OCR runs at roughly 5-15 s per page in the browser, plus a one-time
// download of the recognition model and language data).
const OCR_MAX_PAGES = 3;
// A4 at 2x is about 150 DPI — plenty for clean raster text. CVAI exports
// are rasterized at 2.5x, so rendering higher would add no detail.
const OCR_RENDER_SCALE = 2;
// CVs on CVAI are in Spanish or English; load both language packs.
const OCR_LANGUAGES = ["spa", "eng"];

/**
 * Render the first pages of a PDF to PNG data URLs (browser canvas).
 * Used only by the OCR fallback, when the PDF has no text layer.
 */
async function renderPagesToImages(
  pdfjs: typeof import("pdfjs-dist"),
  data: Uint8Array,
  totalPages: number,
): Promise<string[]> {
  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
  });

  try {
    const doc = await loadingTask.promise;
    const pages = Math.min(doc.numPages, totalPages);
    const images: string[] = [];

    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: OCR_RENDER_SCALE });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      await page.render({ canvasContext: ctx, viewport }).promise;
      images.push(canvas.toDataURL("image/png"));
      page.cleanup();
    }

    return images;
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}

/**
 * OCR fallback for image-only / scanned PDFs. Renders pages to images and
 * reads them with tesseract.js (lazy-loaded, so text PDFs never pay for it).
 * Returns the recognised text (possibly empty). Throws only if the OCR
 * engine itself cannot start — the caller then shows the generic
 * "no legible text" error.
 */
async function ocrPdf(
  pdfjs: typeof import("pdfjs-dist"),
  data: Uint8Array,
  numPages: number,
  onProgress?: (progress: PdfOcrProgress) => void,
): Promise<string> {
  const totalPages = Math.min(numPages, OCR_MAX_PAGES);
  let currentPage = 0;

  const report = (partial: Omit<PdfOcrProgress, "ocr">) => {
    onProgress?.({ ocr: true, ...partial });
  };

  report({
    page: 0,
    totalPages,
    progress: 0.02,
    message: "Convirtiendo las páginas del PDF a imagen…",
  });
  const images = await renderPagesToImages(pdfjs, data, totalPages);
  if (images.length === 0) return "";

  // Lazy-load tesseract.js only when OCR is actually needed. No explicit
  // worker/core/language paths: the library's own defaults load the worker
  // script, WASM core and language data from the jsDelivr CDN pinned to the
  // installed tesseract.js version, so the OCR runtime always matches the
  // dependency in package.json.
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(OCR_LANGUAGES, 1, {
    logger: (m: { status: string; progress: number }) => {
      const p = typeof m.progress === "number" ? m.progress : 0;
      if (m.status === "loading language traineddata") {
        report({
          page: 0,
          totalPages,
          progress: 0.2 + p * 0.25,
          message: "Descargando datos de idioma (español e inglés)…",
        });
      } else if (m.status === "recognizing text") {
        report({
          page: currentPage,
          totalPages,
          progress: 0.45 + ((currentPage - 1 + p) / totalPages) * 0.55,
          message: `Leyendo el texto de la página ${currentPage} de ${totalPages}…`,
        });
      } else if (
        m.status === "loading tesseract core" ||
        m.status === "initializing tesseract" ||
        m.status === "initializing api"
      ) {
        report({
          page: 0,
          totalPages,
          progress: 0.02 + p * 0.18,
          message: "Preparando el reconocimiento de texto…",
        });
      }
    },
  });

  try {
    const pageTexts: string[] = [];
    for (let i = 0; i < images.length; i++) {
      currentPage = i + 1;
      const { data: ocrData } = await worker.recognize(images[i]);
      const text = (ocrData.text || "").trim();
      if (text) pageTexts.push(text);
      report({
        page: currentPage,
        totalPages,
        progress: 0.45 + (currentPage / totalPages) * 0.55,
        message: `Texto leído de la página ${currentPage} de ${totalPages}.`,
      });
    }
    return pageTexts.join("\n\n");
  } finally {
    await worker.terminate().catch(() => undefined);
  }
}

export async function extractTextFromPdf(
  file: File,
  onProgress?: (progress: PdfOcrProgress) => void,
): Promise<PdfExtractionResult> {
  if (typeof window === "undefined") {
    throw new Error("La extracción de PDF solo está disponible en el navegador.");
  }

  // Dynamically import pdfjs-dist on client
  const pdfjs = await import("pdfjs-dist");

  // Configure worker (documented pdf.js + Vite pattern)
  const workerUrl = resolveWorkerUrl(pdfjs);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const arrayBuffer = await file.arrayBuffer();
  const data = new Uint8Array(arrayBuffer);

  let lastError: unknown = null;
  let numPagesSeen = 0;

  // Two attempts: (1) Web Worker, (2) main thread. The second attempt only
  // runs if the first failed or found no readable text.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt === 1) {
      await enableMainThreadWorker(pdfjs, workerUrl);
    }
    try {
      // Fresh copy per attempt: pdf.js transfers (detaches) the buffer.
      const raw = await extractOnce(pdfjs, data.slice());
      numPagesSeen = raw.numPages;
      const text = stripControlChars(raw.text);
      if (hasReadableText(text)) {
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        return {
          text,
          numPages: raw.numPages,
          wordCount: words,
          characterCount: text.length,
          ocrUsed: false,
        };
      }
      // No readable text on this attempt — fall through to the retry (or, on
      // the last attempt, to the OCR fallback below).
      lastError = null;
    } catch (err) {
      if (isPasswordError(err)) {
        throw new Error(
          "El PDF está protegido con contraseña. Sube una copia sin contraseña o pega el texto de tu currículum manualmente.",
        );
      }
      if (isInvalidPdfError(err)) {
        throw new Error(
          "El archivo no es un PDF válido o está dañado. Revisa el archivo e inténtalo de nuevo.",
        );
      }
      lastError = err;
    }
  }

  if (lastError) {
    // Both attempts failed to load the document at all.
    console.error("[pdf-parser] No se pudo extraer el texto del PDF:", lastError);
    throw new Error(
      "No se pudo leer el archivo PDF. Revisa que no esté dañado y vuelve a intentarlo.",
    );
  }

  // The document loaded but has no text layer: image-only / scanned PDF
  // (including the JPEG-based PDFs CVAI itself downloads). Fall back to OCR.
  try {
    const ocrText = await ocrPdf(pdfjs, data, numPagesSeen, onProgress);
    const clean = stripControlChars(ocrText);
    if (hasReadableText(clean)) {
      const words = clean.trim().split(/\s+/).filter(Boolean).length;
      return {
        text: clean,
        numPages: numPagesSeen,
        wordCount: words,
        characterCount: clean.length,
        ocrUsed: true,
      };
    }
  } catch (ocrErr) {
    // The OCR engine itself failed (e.g. its CDN assets could not load).
    // Fall through to the "no legible text" error below.
    console.error("[pdf-parser] El OCR del PDF falló:", ocrErr);
  }

  throw new Error(NO_READABLE_TEXT_ERROR);
}
