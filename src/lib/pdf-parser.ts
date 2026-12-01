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
 * - The "no legible text" error is reserved for PDFs that genuinely have no
 *   extractable text layer: scanned images, rasterized exports (such as the
 *   JPEG-based PDFs CVAI itself downloads via html2canvas), or text
 *   converted to outlines. Fonts without a ToUnicode map yield raw glyph
 *   codes (control characters); those are stripped and treated as
 *   unreadable instead of being analysed as garbage.
 */

export interface PdfExtractionResult {
  text: string;
  numPages: number;
  wordCount: number;
  characterCount: number;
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

export async function extractTextFromPdf(file: File): Promise<PdfExtractionResult> {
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

  // Two attempts: (1) Web Worker, (2) main thread. The second attempt only
  // runs if the first failed or found no readable text.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt === 1) {
      await enableMainThreadWorker(pdfjs, workerUrl);
    }
    try {
      // Fresh copy per attempt: pdf.js transfers (detaches) the buffer.
      const raw = await extractOnce(pdfjs, data.slice());
      const text = stripControlChars(raw.text);
      if (hasReadableText(text)) {
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        return {
          text,
          numPages: raw.numPages,
          wordCount: words,
          characterCount: text.length,
        };
      }
      // No readable text on this attempt — fall through to the retry (or,
      // on the last attempt, to the "no legible text" error below).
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

  throw new Error(NO_READABLE_TEXT_ERROR);
}
