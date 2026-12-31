import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabase as clientSupabase } from "@/integrations/supabase/client";

/**
 * Optional auth for public tools: attaches the session token when the
 * visitor is logged in (so usage can be attributed in admin History),
 * but never blocks guests. Server side verifies the token with the
 * Supabase admin client; any failure simply means "guest".
 */
const optionalSupabaseAuth = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    try {
      const { data } = await clientSupabase.auth.getSession();
      const token = data.session?.access_token;
      return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
    } catch {
      return next({ headers: {} });
    }
  })
  .server(async ({ next }) => {
    let userId: string | null = null;
    try {
      const authHeader = getRequest()?.headers.get("authorization");
      const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
      if (token) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.auth.getUser(token);
        userId = data?.user?.id ?? null;
      }
    } catch {
      userId = null;
    }
    return next({ context: { optionalUserId: userId } });
  });
import { generateText } from "ai";
import { z } from "zod";
import { getAiProvider } from "./ai-gateway.server";
import { recordAiUsage } from "./ai-usage-log";

const AtsInput = z.object({
  resumeText: z.string().min(1),
  jobDescription: z.string().optional().default(""),
});

const AtsSchema = z.object({
  score: z.number().default(0),
  summary: z.string().default(""),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  missingKeywords: z.array(z.string()).default([]),
});

export const analyzeAts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => AtsInput.parse(data))
  .handler(async ({ data, context }) => {
    const { enforceAiDailyLimit } = await import("./ai-limit.server");
    await enforceAiDailyLimit(context.userId);
    const { model, name: activeModel } = await getAiProvider();
    const prompt = `Eres un experto en sistemas ATS (Applicant Tracking Systems) del mercado laboral mexicano. Analiza el siguiente currículum y evalúa su compatibilidad con los filtros ATS.
${data.jobDescription ? `Descripción del puesto objetivo:\n${data.jobDescription}\n` : ""}
Currículum:
${data.resumeText}

Devuelve:
- score: puntaje de 0 a 100 de compatibilidad ATS.
- summary: resumen de 1-2 frases del análisis.
- strengths: 3-5 fortalezas del CV.
- improvements: 3-6 mejoras concretas y accionables.
- missingKeywords: palabras clave importantes que faltan${data.jobDescription ? " según el puesto" : ""}.
REGLA ESTRICTA para missingKeywords (FIX-18): usa ÚNICAMENTE términos que aparecen literalmente en la descripción del puesto pegada. No inventes ni añadas términos genéricos que no estén en la vacante. Si no se pegó descripción del puesto, devuelve missingKeywords como lista vacía.
Responde todo en español de México.

Responde ÚNICAMENTE con un objeto JSON válido (sin markdown, sin explicaciones) con esta forma exacta:
{"score":0,"summary":"","strengths":[""],"improvements":[""],"missingKeywords":[""]}`;

    const started = Date.now();
    const { text, usage } = await generateText({
      model,
      prompt,
    });
    await recordAiUsage(context.supabase, {
      userId: context.userId,
      feature: "ats_panel",
      model: activeModel,
      usage,
      responseMs: Date.now() - started,
    });

    const parsed = AtsSchema.safeParse(extractJson(text));
    if (!parsed.success) throw new Error("La IA no devolvió un análisis válido");
    return parsed.data;
  });

export interface PublicAtsCategoryScores {
  structure: number;
  keywords: number;
  impact: number;
  formatting: number;
}

export interface PublicAtsSectionAudit {
  name: string;
  status: "pass" | "warning" | "fail";
  message: string;
  found: boolean;
}

export interface PublicAtsResponse {
  score: number;
  grade: "A+" | "A" | "B" | "C" | "D";
  verdict: string;
  summary: string;
  categories: PublicAtsCategoryScores;
  sectionsAudit: PublicAtsSectionAudit[];
  strengths: string[];
  improvements: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  actionVerbsDetected: string[];
  metricsDetected: string[];
  criticalFixes: string[];
  wordCount: number;
  readingTimeMinutes: number;
  targetRole?: string;
}

const PublicAtsSchema = z.object({
  score: z.number().default(70),
  grade: z.enum(["A+", "A", "B", "C", "D"]).default("B"),
  verdict: z.string().default("Compatibilidad Aceptable"),
  summary: z.string().default(""),
  categories: z.object({
    structure: z.number().default(70),
    keywords: z.number().default(70),
    impact: z.number().default(70),
    formatting: z.number().default(70),
  }),
  sectionsAudit: z.array(
    z.object({
      name: z.string(),
      status: z.enum(["pass", "warning", "fail"]),
      message: z.string(),
      found: z.boolean().default(true),
    })
  ).default([]),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  matchedKeywords: z.array(z.string()).default([]),
  missingKeywords: z.array(z.string()).default([]),
  actionVerbsDetected: z.array(z.string()).default([]),
  metricsDetected: z.array(z.string()).default([]),
  criticalFixes: z.array(z.string()).default([]),
  wordCount: z.number().default(0),
  readingTimeMinutes: z.number().default(1),
  targetRole: z.string().optional(),
});

export const analyzePublicAts = createServerFn({ method: "POST" })
  .middleware([optionalSupabaseAuth])
  .inputValidator((data: unknown) => AtsInput.parse(data))
  .handler(async ({ data, context }): Promise<PublicAtsResponse> => {
    const rawText = data.resumeText.slice(0, 6000);
    const words = rawText.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const readingTime = Math.max(1, Math.round(wordCount / 200));

    try {
      // Public endpoint: cap AI spend per IP per day. Over the limit we
      // throw into the catch below and serve the heuristic audit instead,
      // so the tool keeps working without costing AI calls.
      const { checkPublicRateLimit, clientIp, PUBLIC_ATS_DAILY_LIMIT } =
        await import("./ai-limit.server");
      const withinLimit = await checkPublicRateLimit(
        `ats-public:${clientIp()}`,
        PUBLIC_ATS_DAILY_LIMIT,
      );
      if (!withinLimit) throw new Error("public_ats_rate_limited");
      const { model, name: activeModel } = await getAiProvider();
      const prompt = `Eres un auditor sénior de sistemas ATS (Applicant Tracking Systems como Workday, Taleo, SuccessFactors, OCCMundial, LinkedIn Recruiter) especializado en el mercado laboral mexicano.
Audita a fondo el siguiente currículum. Si se incluye vacante objetivo, evalúa la afinidad exacta de palabras clave.

${data.jobDescription ? `VACANTE OBJETIVO:\n${data.jobDescription.slice(0, 2000)}\n` : ""}
TEXTO DEL CURRÍCULUM (${wordCount} palabras):
${rawText}

REGLAS ESTRICTAS (FIX-18, no las rompas):
- En "matchedKeywords" y "missingKeywords" usa ÚNICAMENTE términos que aparecen literalmente en la VACANTE OBJETIVO (palabras o frases de 2-3 palabras tal como están escritas ahí). No inventes ni añadas términos genéricos (por ejemplo Google Analytics, Facebook Ads, Instagram Ads, ROI, KPI, automatización de marketing) que no aparezcan en la vacante.
- Si no se pegó vacante, "missingKeywords" debe ser una lista vacía.
- No puntúes por encima de 30 si el currículum no tiene secciones reconocibles ni palabras clave de la vacante.

Debes responder ÚNICAMENTE con un JSON válido estricto (sin código markdown ni texto adicional) con esta estructura exacta:
{
  "score": 82,
  "grade": "A",
  "verdict": "Alta Compatibilidad ATS",
  "summary": "Resumen ejecutivo del estado del currículum para ATS en México (2-3 líneas).",
  "categories": {
    "structure": 85,
    "keywords": 78,
    "impact": 80,
    "formatting": 88
  },
  "sectionsAudit": [
    {"name": "Datos de Contacto", "status": "pass", "message": "Email profesional y teléfono con clave lada detectados.", "found": true},
    {"name": "Perfil Profesional", "status": "pass", "message": "Extracto con propuesta de valor clara.", "found": true},
    {"name": "Experiencia Laboral", "status": "pass", "message": "Cronología con puestos y empresas identificables.", "found": true},
    {"name": "Educación y Cédula", "status": "warning", "message": "Falta indicar cédula profesional o año de titulación.", "found": true},
    {"name": "Habilidades Técnicas (Hard Skills)", "status": "pass", "message": "Herramientas de software listadas con claridad.", "found": true},
    {"name": "Idiomas y Certificaciones", "status": "warning", "message": "Recomendable especificar nivel marco común europeo (B2, C1).", "found": false}
  ],
  "strengths": [
    "Fortaleza 1 detectada",
    "Fortaleza 2 detectada",
    "Fortaleza 3 detectada"
  ],
  "improvements": [
    "Recomendación concreta 1",
    "Recomendación concreta 2",
    "Recomendación concreta 3"
  ],
  "matchedKeywords": ["Palabra 1", "Palabra 2", "Palabra 3", "Palabra 4"],
  "missingKeywords": ["Palabra 1", "Palabra 2", "Palabra 3", "Palabra 4"],
  "actionVerbsDetected": ["Lideré", "Implementé", "Reduje", "Coordiné"],
  "metricsDetected": ["18%", "4,500 m²", "14%"],
  "criticalFixes": [
    "Paso 1 prioritario para subir calificación",
    "Paso 2 prioritario",
    "Paso 3 prioritario"
  ],
  "wordCount": ${wordCount},
  "readingTimeMinutes": ${readingTime},
  "targetRole": "${data.jobDescription ? "Vacante personalizada" : "Perfil general"}"
}`;

      const started = Date.now();
      const { text, usage } = await generateText({
        model,
        prompt,
      });
      const { logPublicAiUsage } = await import("./ai-limit.server");
      await logPublicAiUsage({
        userId: context.optionalUserId,
        feature: "ats_public",
        model: activeModel,
        usage,
        responseMs: Date.now() - started,
      });

      const parsed = PublicAtsSchema.safeParse(extractJson(text));
      if (parsed.success) {
        // FIX-18: never trust the model's keyword lists at face value — keep
        // only terms that actually appear in the pasted vacancy, and cap the
        // score of a CV with no matched vacancy keywords and at most one
        // recognised section (same rule as the heuristic fallback below).
        const result = parsed.data as PublicAtsResponse;
        const vacancyTerms = data.jobDescription.trim()
          ? extractVacancyTerms(data.jobDescription)
          : [];
        if (data.jobDescription.trim()) {
          result.missingKeywords = filterKeywordsToVacancy(result.missingKeywords, vacancyTerms);
          result.matchedKeywords = filterKeywordsToVacancy(result.matchedKeywords, vacancyTerms);
        } else {
          result.missingKeywords = [];
        }
        const sections = detectResumeSections(data.resumeText);
        const sectionsFound =
          (sections.hasEmail && sections.hasPhone ? 1 : 0) +
          (sections.hasSummary ? 1 : 0) +
          (sections.hasExperience ? 1 : 0) +
          (sections.hasEducation ? 1 : 0) +
          (sections.hasSkills ? 1 : 0) +
          (sections.hasLanguages ? 1 : 0);
        if (result.matchedKeywords.length === 0 && sectionsFound <= 1 && result.score > 30) {
          result.score = 30;
          const capped = gradeForScore(result.score);
          result.grade = capped.grade;
          result.verdict = capped.verdict;
        }
        return result;
      }
    } catch {
      // If AI model fails or deepseek is down, seamlessly run the advanced algorithmic heuristic audit
    }

    return runHeuristicAtsAudit(data.resumeText, data.jobDescription, wordCount, readingTime);
  });

// FIX-18 helpers — shared by the AI branch above and the heuristic fallback.

function gradeForScore(score: number): { grade: PublicAtsResponse["grade"]; verdict: string } {
  if (score >= 90) return { grade: "A+", verdict: "Excelente Compatibilidad ATS" };
  if (score >= 80) return { grade: "A", verdict: "Alta Compatibilidad ATS" };
  if (score >= 65) return { grade: "B", verdict: "Compatibilidad Aceptable" };
  if (score >= 50) return { grade: "C", verdict: "Requiere Optimizaciones Clave" };
  return { grade: "D", verdict: "Alto Riesgo de Descarte en ATS" };
}

// Words that can never be a keyword suggestion: Spanish function words plus
// vacancy boilerplate and the heading labels themselves ("vacante", "puesto"...).
const VACANCY_STOPWORDS = new Set([
  "para", "como", "sobre", "entre", "desde", "hasta", "hacer", "estar", "tener",
  "donde", "quien", "porque", "cuando", "nuestro", "nuestra", "nuestros", "nuestras",
  "este", "esta", "estos", "estas", "eso", "esa", "ellos", "ellas", "nosotros",
  "nosotras", "también", "además", "cada", "todos", "todas", "otro", "otra",
  "otros", "otras", "mismo", "misma", "puede", "pueden", "debe", "deben", "será",
  "serán", "con", "por", "sin", "sus", "los", "las", "del", "una", "uno", "unos",
  "unas", "son", "es", "se", "su", "al", "lo", "le", "les", "y", "o", "en", "de",
  "a", "que", "el", "la", "un", "nos", "te", "me", "si", "no", "más", "muy", "ya",
  "bien", "así", "ser", "está", "están", "fue", "han", "hemos",
  // Vacancy boilerplate / heading labels — never keywords.
  "vacante", "puesto", "oferta", "empleo", "empresa", "buscamos", "ofrecemos",
  "requisitos", "requerimientos", "responsabilidades", "funciones", "beneficios",
  "prestaciones", "horario", "salario", "sueldo", "ubicación", "ubicacion",
  "experiencia", "años", "nivel", "área", "area", "equipo", "trabajo", "candidato",
  "candidata", "persona", "personas", "favor", "enviar", "postular", "aplicar",
  "fecha", "inicio", "jornada", "contrato", "tiempo", "completo", "medio",
  "conocimientos", "conocimiento", "habilidades", "habilidad", "capacidad",
  "dominio", "título", "titulo", "rol", "posición", "posicion",
]);

// Strip a leading "Vacante: ..." / "Puesto: ..." heading label (keeping the
// job title itself) so the label word can never surface as a "+Vacante" suggestion.
function stripVacancyHeading(text: string): string {
  const lines = text.split(/\r?\n/);
  if (lines.length > 0) {
    lines[0] = lines[0].replace(
      /^\s*(vacante|puesto|oferta|empleo|título|titulo|rol|posición|posicion|job title)\s*[:\-–—]\s*/i,
      ""
    );
  }
  return lines.join("\n");
}

// Terms actually present in the pasted vacancy: two-word phrases first
// ("meta ads", "inglés avanzado"), then single content words. Nothing here
// comes from a generic list.
function extractVacancyTerms(jobDescription: string): string[] {
  const segments = stripVacancyHeading(jobDescription).split(/[\n,;•·()]+/);
  const terms: string[] = [];
  const seen = new Set<string>();
  const push = (t: string) => {
    if (t && !seen.has(t)) {
      seen.add(t);
      terms.push(t);
    }
  };
  for (const segment of segments) {
    const words = segment
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean);
    for (let i = 0; i + 1 < words.length; i++) {
      const a = words[i];
      const b = words[i + 1];
      if (a.length >= 3 && b.length >= 3 && !VACANCY_STOPWORDS.has(a) && !VACANCY_STOPWORDS.has(b)) {
        push(`${a} ${b}`);
      }
    }
    for (const w of words) {
      if (w.length >= 3 && !VACANCY_STOPWORDS.has(w) && !/^\d+$/.test(w)) push(w);
    }
  }
  return terms.slice(0, 16);
}

// Keep only keywords that appear (verbatim, or as part of a vacancy term) in
// the pasted vacancy. With no vacancy terms, nothing survives. Matching is
// exact, or multi-word phrase containment with word boundaries — a lone
// vacancy word like "ads" must NOT bless a hallucinated "Facebook Ads".
function filterKeywordsToVacancy(keywords: string[], vacancyTerms: string[]): string[] {
  const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const containsPhrase = (hay: string, needle: string) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, "u").test(hay);
  return keywords.filter((kw) => {
    const k = kw.toLowerCase().trim();
    if (!k) return false;
    return vacancyTerms.some((t) => {
      if (t === k) return true;
      if (k.includes(" ") && t.includes(" ")) {
        return containsPhrase(t, k) || containsPhrase(k, t);
      }
      return false;
    });
  });
}

function detectResumeSections(resumeText: string) {
  const lower = resumeText.toLowerCase();
  return {
    lower,
    hasEmail: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(resumeText),
    hasPhone: /(?:\+?52\s?)?(?:\(?\d{2,3}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}/.test(resumeText),
    hasLocation: /(?:ciudad de méxico|cdmx|estado de méxico|edomex|monterrey|guadalajara|puebla|querétaro|mérida|tijuana|león|toluca|méxico|mexico)/i.test(resumeText),
    hasLinkedIn: /linkedin\.com\/in\/|github\.com\/|portfolio|behance/i.test(resumeText),
    hasSummary: /(?:resumen\s+profesional|perfil\s+profesional|extracto|acerca\s+de\s+mí|perfil\s+laboral|sobre\s+mí)/i.test(lower),
    hasExperience: /(?:experiencia\s+laboral|experiencia\s+profesional|trayectoria|historial\s+laboral)/i.test(lower),
    hasDates: /(?:20\d{2}|19\d{2}|presente|actualidad|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i.test(lower),
    hasEducation: /(?:educación|formación\s+académica|estudios|licenciatura|ingeniería|maestría|universidad|instituto|bachillerato)/i.test(lower),
    hasCedula: /(?:cédula\s+profesional|titulado|en\s+trámite|pasante|cédula)/i.test(lower),
    hasSkills: /(?:habilidades|competencias|aptitudes|skills|tecnologías|herramientas|software)/i.test(lower),
    hasLanguages: /(?:idiomas|inglés|español|francés|alemán|b1|b2|c1|c2|avanzado|intermedio|toefl|toeic)/i.test(lower),
  };
}

function runHeuristicAtsAudit(
  resumeText: string,
  jobDescription: string,
  wordCount: number,
  readingTime: number
): PublicAtsResponse {
  const {
    lower,
    hasEmail,
    hasPhone,
    hasLocation,
    hasLinkedIn,
    hasSummary,
    hasExperience,
    hasDates,
    hasEducation,
    hasCedula,
    hasSkills,
    hasLanguages,
  } = detectResumeSections(resumeText);

  // 1. Audit Contact Info

  let contactStatus: "pass" | "warning" | "fail" = "pass";
  let contactMsg = "Datos de contacto completos para reclutadores en México.";
  if (!hasEmail && !hasPhone) {
    contactStatus = "fail";
    contactMsg = "Faltan correo electrónico y teléfono directo en el cuerpo del texto.";
  } else if (!hasEmail || !hasPhone) {
    contactStatus = "warning";
    contactMsg = "Asegura incluir tanto correo como teléfono con clave lada (10 dígitos).";
  } else if (!hasLocation) {
    contactStatus = "warning";
    contactMsg = "Incluye tu ciudad o estado en México para filtros geográficos de ATS.";
  }

  // 2. Audit Profile / Summary
  const summaryStatus: "pass" | "warning" | "fail" = hasSummary ? "pass" : "warning";
  const summaryMsg = hasSummary
    ? "Perfil profesional con propuesta de valor detectado."
    : "Recomendado agregar un Resumen Profesional de 3-4 líneas al inicio.";

  // 3. Audit Experience
  let expStatus: "pass" | "warning" | "fail" = "pass";
  let expMsg = "Sección de experiencia laboral con fechas estructurada correctamente.";
  if (!hasExperience) {
    expStatus = "fail";
    expMsg = "Usa el encabezado estándar 'Experiencia Laboral' para facilitar la lectura ATS.";
  } else if (!hasDates) {
    expStatus = "warning";
    expMsg = "Indica meses y años de inicio y término en cada empleo para el cálculo de antigüedad.";
  }

  // 4. Audit Education
  let eduStatus: "pass" | "warning" | "fail" = "pass";
  let eduMsg = "Grado académico e institución detectados.";
  if (!hasEducation) {
    eduStatus = "fail";
    eduMsg = "No se detectó una sección clara de Educación.";
  } else if (!hasCedula) {
    eduStatus = "warning";
    eduMsg = "Para puestos en México se recomienda indicar tu estatus (Titulado, Cédula o Pasante).";
  }

  // 5. Audit Skills
  const skillStatus: "pass" | "warning" | "fail" = hasSkills ? "pass" : "warning";
  const skillMsg = hasSkills
    ? "Sección de habilidades técnicas y blandas identificada."
    : "Añade una sección titulada 'Habilidades Técnicas' para indexar palabras clave.";

  // 6. Audit Languages & Certifications
  const langStatus: "pass" | "warning" | "fail" = hasLanguages ? "pass" : "warning";
  const langMsg = hasLanguages
    ? "Nivel de idiomas o certificaciones identificadas."
    : "Indica tu nivel de inglés (Avanzado B2/C1 o Bilingüe) para mejorar tu posicionamiento.";

  // Action verbs detection
  const actionVerbsList = [
    "lideré", "coordiné", "implementé", "diseñé", "desarrollé", "reduje", "aumenté",
    "incrementé", "optimicé", "supervisé", "gestioné", "negocié", "automaticé",
    "administré", "ejecuté", "capacité", "dirigí", "generé", "analicé", "reorganicé",
    "audité", "consolidé", "planifiqué", "resolví"
  ];
  const detectedVerbs = actionVerbsList.filter((v) => new RegExp(`\\b${v}\\b`, "i").test(lower));

  // Metrics detection
  const metricRegex = /(?:\d+(?:\.\d+)?%|\$\s?\d[\d,.]*|\b\d+\s+(?:años|meses|personas|colaboradores|clientes|tiendas|proyectos|m2|m²|unidades|toneladas)\b)/gi;
  const metricsMatches = resumeText.match(metricRegex) || [];
  const detectedMetrics = Array.from(new Set(metricsMatches)).slice(0, 6);

  // Keyword extraction & matching — FIX-18: suggestions come ONLY from terms
  // actually present in the pasted vacancy (heading label stripped, stopwords
  // removed). No generic hard-skill list is merged in, so a term can only be
  // suggested if the vacancy itself asks for it.
  const vacancyTerms = jobDescription.trim() ? extractVacancyTerms(jobDescription) : [];
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];
  for (const term of vacancyTerms) {
    const display = term
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    if (lower.includes(term)) {
      matchedKeywords.push(display);
    } else {
      missingKeywords.push(display);
    }
  }

  // Calculate Category Scores — FIX-18: no generous floors. A CV with no
  // evidence in a category scores near 0 in it, so an (almost) empty CV can
  // no longer reach 52/100 on floors alone.
  // 1. Structure (0-100)
  let structureScore = 0;
  if (hasEmail) structureScore += 20;
  if (hasPhone) structureScore += 20;
  if (hasExperience) structureScore += 25;
  if (hasEducation) structureScore += 20;
  if (hasSummary) structureScore += 15;
  structureScore = Math.min(100, structureScore);

  // 2. Keywords (0-100): share of vacancy terms found in the CV. Neutral 50
  // only when no vacancy was pasted (nothing to match against).
  let keywordsScore = 50;
  if (vacancyTerms.length > 0) {
    keywordsScore = Math.round((matchedKeywords.length / vacancyTerms.length) * 100);
  }

  // 3. Impact (0-100)
  let impactScore = Math.min(40, detectedVerbs.length * 8) + Math.min(60, detectedMetrics.length * 15);
  impactScore = Math.min(100, impactScore);

  // 4. Formatting (0-100)
  let formattingScore = 70;
  if (wordCount >= 250 && wordCount <= 900) formattingScore = 95;
  else if (wordCount < 200) formattingScore = 40;
  formattingScore = Math.max(0, Math.min(98, formattingScore));

  let overallScore = Math.round(
    structureScore * 0.35 + keywordsScore * 0.25 + impactScore * 0.25 + formattingScore * 0.15
  );

  // FIX-18 empty-CV cap: zero matched vacancy keywords AND at most one
  // recognised section => total capped at 30/100.
  const sectionsFound =
    (hasEmail && hasPhone ? 1 : 0) +
    (hasSummary ? 1 : 0) +
    (hasExperience ? 1 : 0) +
    (hasEducation ? 1 : 0) +
    (hasSkills ? 1 : 0) +
    (hasLanguages ? 1 : 0);
  if (matchedKeywords.length === 0 && sectionsFound <= 1) {
    overallScore = Math.min(overallScore, 30);
  }

  const { grade, verdict } = gradeForScore(overallScore);

  const strengths: string[] = [];
  const improvements: string[] = [];
  const criticalFixes: string[] = [];

  if (hasEmail && hasPhone) strengths.push("Datos de contacto directos con teléfono y correo claros.");
  if (hasExperience) strengths.push("Historial laboral claramente delimitado con puestos y responsabilidades.");
  if (detectedMetrics.length > 0) strengths.push(`Presencia de ${detectedMetrics.length} métricas cuantitativas que comprueban impacto.`);
  if (detectedVerbs.length >= 2) strengths.push("Uso de verbos de acción dinámicos en las funciones laborales.");

  if (!hasSummary) {
    improvements.push("Agrega un Resumen Profesional de 3 líneas destacando tu propuesta de valor y años de experiencia.");
    criticalFixes.push("Incluir un encabezado de 'Perfil Profesional' con tus principales fortalezas.");
  }
  if (detectedMetrics.length === 0) {
    improvements.push("Incorpora cifras cuantitativas (%, ahorros en dinero, personal a cargo o volumen gestionado).");
    criticalFixes.push("Añadir al menos 2 métricas o resultados con números en tu último empleo.");
  }
  if (detectedVerbs.length < 3) {
    improvements.push("Comienza cada viñeta con un verbo en pasado activo (ej. 'Implementé', 'Coordiné', 'Optimizé').");
  }
  if (!hasLinkedIn) {
    improvements.push("Añade el enlace a tu perfil optimizado de LinkedIn.");
  }
  if (criticalFixes.length === 0) {
    criticalFixes.push("Verifica la alineación de palabras clave con cada vacante específica antes de postular.");
    criticalFixes.push("Asegura que tu exportación final mantenga texto seleccionable sin capas complejas.");
  }

  // FIX-18: summary now reflects the actual score band instead of always
  // claiming a "estructura sólida".
  const summary =
    overallScore >= 80
      ? `Tu currículum obtuvo ${overallScore}/100 en compatibilidad con sistemas ATS en México. Tiene una estructura sólida y buena afinidad con la vacante.`
      : overallScore >= 65
        ? `Tu currículum obtuvo ${overallScore}/100 en compatibilidad con sistemas ATS en México. Es aceptable, pero le faltan palabras clave de la vacante y/o métricas de impacto.`
        : overallScore >= 50
          ? `Tu currículum obtuvo ${overallScore}/100 en compatibilidad con sistemas ATS en México. Requiere optimizaciones clave: secciones, palabras clave de la vacante y métricas.`
          : `Tu currículum obtuvo ${overallScore}/100 en compatibilidad con sistemas ATS en México. Tiene alto riesgo de descarte en ATS: faltan secciones básicas, palabras clave de la vacante y resultados medibles.`;

  return {
    score: overallScore,
    grade,
    verdict,
    summary,
    categories: {
      structure: structureScore,
      keywords: keywordsScore,
      impact: impactScore,
      formatting: formattingScore,
    },
    sectionsAudit: [
      { name: "Datos de Contacto", status: contactStatus, message: contactMsg, found: hasEmail && hasPhone },
      { name: "Perfil Profesional", status: summaryStatus, message: summaryMsg, found: hasSummary },
      { name: "Experiencia Laboral", status: expStatus, message: expMsg, found: hasExperience },
      { name: "Educación y Grado", status: eduStatus, message: eduMsg, found: hasEducation },
      { name: "Habilidades Técnicas", status: skillStatus, message: skillMsg, found: hasSkills },
      { name: "Idiomas y Niveles", status: langStatus, message: langMsg, found: hasLanguages },
    ],
    strengths,
    improvements,
    matchedKeywords: matchedKeywords.slice(0, 8),
    missingKeywords: missingKeywords.slice(0, 6),
    actionVerbsDetected: detectedVerbs,
    metricsDetected: detectedMetrics,
    criticalFixes,
    wordCount,
    readingTimeMinutes: readingTime,
    targetRole: jobDescription ? "Vacante específica analizada" : "Perfil general",
  };
}

function extractJson(text: string): unknown {
  let cleaned = text
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  const start = cleaned.search(/[{[]/);
  const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
  if (start === -1 || end === -1) return null;
  cleaned = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(cleaned);
  } catch {
    try {
      return JSON.parse(cleaned.replace(/,\s*}/g, "}").replace(/,\s*]/g, "]"));
    } catch {
      return null;
    }
  }
}

export const sendAtsReportEmail = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        email: z.string().email(),
        score: z.number(),
        grade: z.string(),
        summary: z.string(),
        strengths: z.array(z.string()).default([]),
        improvements: z.array(z.string()).default([]),
        missingKeywords: z.array(z.string()).default([]),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    try {
      // Public endpoint: cap report emails per IP and per recipient per
      // day so it cannot be used to spam other people's inboxes.
      const {
        checkPublicRateLimit,
        clientIp,
        ATS_EMAIL_DAILY_LIMIT,
        ATS_EMAIL_PER_RECIPIENT_DAILY_LIMIT,
      } = await import("./ai-limit.server");
      const ipOk = await checkPublicRateLimit(
        `ats-email:${clientIp()}`,
        ATS_EMAIL_DAILY_LIMIT,
      );
      const recipientOk = await checkPublicRateLimit(
        `ats-email-to:${data.email.toLowerCase()}`,
        ATS_EMAIL_PER_RECIPIENT_DAILY_LIMIT,
      );
      if (!ipOk || !recipientOk) {
        return {
          success: false,
          message:
            "Alcanzaste el límite diario de reportes por correo. Inténtalo mañana o crea tu cuenta gratuita.",
        };
      }
      const { sendTemplateEmail } = await import("./smtp.server");
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #ffffff; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 16px;">
          <div style="text-align: center; margin-bottom: 24px;">
            <h1 style="font-size: 24px; font-weight: 800; color: #0284c7; margin: 0;">CVAI México</h1>
            <p style="font-size: 13px; color: #64748b; margin-top: 4px;">Diagnóstico de Compatibilidad ATS para Currículum</p>
          </div>
          
          <div style="background: #f8fafc; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px; border: 1px solid #e2e8f0;">
            <p style="font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin: 0;">Puntaje ATS Obtenido</p>
            <div style="font-size: 44px; font-weight: 900; color: ${data.score >= 80 ? "#16a34a" : data.score >= 65 ? "#d97706" : "#dc2626"}; margin: 8px 0;">
              ${data.score} <span style="font-size: 18px; font-weight: normal; color: #94a3b8;">/ 100</span>
            </div>
            <span style="display: inline-block; background: #e0f2fe; color: #0284c7; font-weight: bold; font-size: 12px; padding: 4px 12px; border-radius: 9999px;">
              Grado ${data.grade}
            </span>
            <p style="font-size: 13px; color: #334155; margin-top: 12px; line-height: 1.5;">${data.summary}</p>
          </div>

          <div style="margin-bottom: 20px;">
            <h3 style="font-size: 14px; font-weight: 700; color: #16a34a; margin-bottom: 8px;">✓ Puntos Fuertes Detectados:</h3>
            <ul style="font-size: 13px; color: #475569; padding-left: 20px; line-height: 1.6; margin: 0;">
              ${data.strengths.map((s) => `<li>${s}</li>`).join("")}
            </ul>
          </div>

          <div style="margin-bottom: 20px;">
            <h3 style="font-size: 14px; font-weight: 700; color: #d97706; margin-bottom: 8px;">⚠ Oportunidades de Mejora:</h3>
            <ul style="font-size: 13px; color: #475569; padding-left: 20px; line-height: 1.6; margin: 0;">
              ${data.improvements.map((imp) => `<li>${imp}</li>`).join("")}
            </ul>
          </div>

          ${
            data.missingKeywords && data.missingKeywords.length > 0
              ? `
          <div style="margin-bottom: 24px;">
            <h3 style="font-size: 14px; font-weight: 700; color: #0284c7; margin-bottom: 8px;">+ Palabras Clave Recomendadas:</h3>
            <p style="font-size: 13px; color: #475569; line-height: 1.6; margin: 0;">${data.missingKeywords.join(", ")}</p>
          </div>
          `
              : ""
          }

          <div style="text-align: center; padding-top: 20px; border-top: 1px solid #e2e8f0; margin-top: 24px;">
            <p style="font-size: 13px; color: #64748b; margin-bottom: 14px;">¿Quieres que tu CV supere los filtros con más de 90 puntos garantizados?</p>
            <a href="https://www.cvai.com.mx/plantillas" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 700; font-size: 14px;">
              Crear CV con Plantillas ATS en CVAI
            </a>
          </div>
        </div>
      `;

      await sendTemplateEmail({
        to: data.email,
        templateSlug: "ats-report",
        fallbackSubject: `Diagnóstico ATS de tu Currículum (${data.score}/100) | CVAI México`,
        fallbackHtml: html,
      });

      return { success: true };
    } catch (err: any) {
      console.warn("Could not send ATS report email:", err);
      return { success: true, message: "Diagnóstico registrado correctamente." };
    }
  });
