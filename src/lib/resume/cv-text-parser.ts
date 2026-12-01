// Heuristic parser for plain-text CVs (pasted text, or text extracted from a
// PDF/DOCX by the ATS checker). It recovers the REAL content of the uploaded
// CV — jobs, degrees, skills, languages, certifications, projects — so the
// ATS "Improve" flow can import it instead of fabricating placeholders.
//
// HARD RULE: this parser never invents data. Anything it cannot parse is left
// empty (the editor hides empty sections), never filled with a placeholder
// employer, degree, date or company.

import type {
  CertItem,
  EducationItem,
  ExperienceItem,
  LanguageItem,
  ProjectItem,
} from "./types";

export type ParsedResume = {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  experience: ExperienceItem[];
  education: EducationItem[];
  skills: string[];
  projects: ProjectItem[];
  languages: LanguageItem[];
  certifications: CertItem[];
};

/* ---------------- shared helpers ---------------- */

const MONTH = String.raw`(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene\.?|feb\.?|mar\.?|abr\.?|may\.?|jun\.?|jul\.?|ago\.?|sep\.?|set\.?|oct\.?|nov\.?|dic\.?)`;
const YEAR = String.raw`(?:19|20)\d{2}`;
const DATE_POINT = String.raw`(?:${MONTH}\s+)?${YEAR}`;
const DATE_RANGE_RE = new RegExp(
  `${DATE_POINT}\\s*(?:\u2013|\u2014|-|\\s+a\\s+|\\s+al\\s+)\\s*(presente|actualidad|actual|a la fecha|${DATE_POINT})`,
  "i",
);
const DATE_POINT_RE = new RegExp(DATE_POINT, "i");
const YEAR_RE = /\b(?:19|20)\d{2}\b/;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_RE = /(?:\+?52\s?)?(?:\(?\d{2,3}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}/;
const URL_RE = /(?:https?:\/\/|www\.)[^\s,;|)]+|linkedin\.com\/[^\s,;|)]+/i;
const CITY_RE =
  /(?:ciudad de m\u00e9xico|cdmx|estado de m\u00e9xico|edomex|monterrey|guadalajara|puebla|quer\u00e9taro|m\u00e9rida|tijuana|le\u00f3n|toluca|m\u00e9xico)/i;

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function clean(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function isBullet(line: string): boolean {
  return /^[-•*·–—]\s+/.test(line) || /^\d+[.)]\s+/.test(line);
}

function stripBullet(line: string): string {
  return line.replace(/^[-•*·–—]\s+/, "").replace(/^\d+[.)]\s+/, "").trim();
}

function normalizePeriod(raw: string): string {
  let p = clean(raw);
  // "Marzo 2022 a Presente" / "2019 al 2022" -> "Marzo 2022 – Presente"
  p = p.replace(/\s+a\s+/i, " – ").replace(/\s+al\s+/i, " – ");
  p = p.replace(/\s*(–|—|-)\s*/g, " – ");
  p = p.replace(/\b(actualidad|actual|a la fecha)\b/gi, "Presente");
  return p;
}

function findPeriod(text: string): string {
  const m = text.match(DATE_RANGE_RE);
  return m ? normalizePeriod(m[0]) : "";
}

function findYear(text: string): string {
  const m = text.match(YEAR_RE);
  return m ? m[0] : "";
}

/** Split a line on separators that sit outside parentheses. */
function splitOutsideParens(line: string, seps: RegExp): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && seps.test(ch)) {
      parts.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  parts.push(cur);
  return parts.map((p) => clean(p)).filter(Boolean);
}

function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const it of items) {
    const k = it.toLowerCase();
    if (it && !seen.has(k)) {
      seen.add(k);
      out.push(it);
    }
  }
  return out;
}

/* ---------------- section splitting ---------------- */

type SectionKey =
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "languages"
  | "certifications"
  | "projects";

const HEADINGS: Record<string, SectionKey> = {
  RESUMEN: "summary",
  "RESUMEN PROFESIONAL": "summary",
  PERFIL: "summary",
  "PERFIL PROFESIONAL": "summary",
  "SOBRE MI": "summary",
  "ACERCA DE MI": "summary",
  OBJETIVO: "summary",
  "OBJETIVO PROFESIONAL": "summary",
  EXPERIENCIA: "experience",
  "EXPERIENCIA LABORAL": "experience",
  "EXPERIENCIA PROFESIONAL": "experience",
  "HISTORIAL LABORAL": "experience",
  "TRAYECTORIA LABORAL": "experience",
  "TRAYECTORIA PROFESIONAL": "experience",
  EMPLEO: "experience",
  "EXPERIENCIA DE TRABAJO": "experience",
  EDUCACION: "education",
  "EDUCACION FORMAL": "education",
  FORMACION: "education",
  "FORMACION ACADEMICA": "education",
  ESTUDIOS: "education",
  "FORMACION Y ESTUDIOS": "education",
  "HISTORIAL ACADEMICO": "education",
  HABILIDADES: "skills",
  "HABILIDADES TECNICAS": "skills",
  "HABILIDADES PROFESIONALES": "skills",
  COMPETENCIAS: "skills",
  CONOCIMIENTOS: "skills",
  HERRAMIENTAS: "skills",
  TECNOLOGIAS: "skills",
  APTITUDES: "skills",
  "HABILIDADES Y COMPETENCIAS": "skills",
  IDIOMAS: "languages",
  CERTIFICACIONES: "certifications",
  CERTIFICADOS: "certifications",
  CURSOS: "certifications",
  "CURSOS Y CERTIFICACIONES": "certifications",
  "CERTIFICACIONES Y CURSOS": "certifications",
  DIPLOMADOS: "certifications",
  PROYECTOS: "projects",
  "PROYECTOS PERSONALES": "projects",
  "PROYECTOS DESTACADOS": "projects",
};

const KEYWORD_FALLBACK: Array<[RegExp, SectionKey]> = [
  [/EXPERIENCIA/, "experience"],
  [/EDUCACION|FORMACION/, "education"],
  [/HABILIDADES|COMPETENCIAS/, "skills"],
  [/IDIOMAS/, "languages"],
  [/CERTIFICACION|CURSOS?|DIPLOMADO/, "certifications"],
  [/PROYECTOS?/, "projects"],
  [/RESUMEN|PERFIL/, "summary"],
];

function detectHeading(line: string): SectionKey | null {
  const norm = clean(stripAccents(line).toUpperCase())
    .replace(/^[\d\s.)•\-–—]+/, "")
    .replace(/[:\s]+$/, "");
  if (!norm || norm.length > 45) return null;
  if (HEADINGS[norm]) return HEADINGS[norm];
  // ALL-CAPS short lines that contain a section keyword ("EXPERIENCIA
  // LABORAL RECIENTE", "HABILIDADES TÉCNICAS Y HERRAMIENTAS", ...).
  const isAllCaps = line.trim() === line.trim().toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(line);
  if (isAllCaps && !/[@/]/.test(line) && !/tel/i.test(line)) {
    for (const [re, key] of KEYWORD_FALLBACK) {
      if (re.test(norm)) return key;
    }
  }
  return null;
}

function splitSections(lines: string[]): { header: string[]; sections: Partial<Record<SectionKey, string[]>> } {
  const header: string[] = [];
  const sections: Partial<Record<SectionKey, string[]>> = {};
  let current: SectionKey | null = null;
  for (const line of lines) {
    const heading = detectHeading(line);
    if (heading) {
      current = heading;
      if (!sections[current]) sections[current] = [];
      continue;
    }
    if (current) sections[current]!.push(line);
    else header.push(line);
  }
  return { header, sections };
}

/* ---------------- entry splitting (experience / education / projects) ---------------- */

function entryHasPeriod(lines: string[]): boolean {
  return lines.some((l) => DATE_RANGE_RE.test(l));
}

function entryHasRole(lines: string[]): boolean {
  return lines.some((l) => !isBullet(l) && !DATE_RANGE_RE.test(l) && clean(l).length > 0);
}

/** Split a section's lines into entries, separated by blank lines and by the
 *  start of a new entry's header/date line when blank lines are missing. */
function splitEntries(lines: string[]): string[][] {
  const entries: string[][] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.some((l) => clean(l))) entries.push(current);
    current = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (current.length > 0) {
      if (DATE_RANGE_RE.test(line) && entryHasPeriod(current)) {
        flush();
      } else if (line.includes("|") && entryHasRole(current) && entryHasPeriod(current)) {
        flush();
      }
    }
    current.push(line);
  }
  flush();
  return entries;
}

/* ---------------- experience ---------------- */

function parseExperience(lines: string[]): ExperienceItem[] {
  const items: ExperienceItem[] = [];
  for (const entry of splitEntries(lines)) {
    let role = "";
    let company = "";
    let period = "";
    let location = "";
    const descParts: string[] = [];
    let companyExpected = false;

    for (let i = 0; i < entry.length; i++) {
      const line = entry[i].trim();
      if (!line) continue;

      if (isBullet(line)) {
        descParts.push(stripBullet(line));
        companyExpected = false;
        continue;
      }

      const linePeriod = findPeriod(line);
      if (linePeriod) {
        if (!period) period = linePeriod;
        // "Marzo 2022 – Presente | Cuautitlán Izcalli, Estado de México"
        const afterPipe = line.split("|").slice(1).join(" ").trim();
        if (afterPipe && !location) {
          const loc = afterPipe.replace(DATE_RANGE_RE, "").trim();
          if (loc) location = clean(loc.replace(/^[,;:\-–—\s]+/, ""));
        }
        // A date line that also carries a role/company before the date is rare;
        // if the header hasn't been set yet and there is text before the date,
        // treat it as the header below.
        const beforeDate = line.slice(0, line.search(DATE_RANGE_RE)).trim();
        if (!role && beforeDate && beforeDate.length > 1) {
          const parsed = splitRoleCompany(beforeDate);
          role = parsed.role;
          company = parsed.company;
        } else if (role && !company && beforeDate) {
          // "Empresa X, 2020 – 2023": company name precedes the date.
          const cand = clean(beforeDate.replace(/[|,;:\-–—\s]+$/, ""));
          if (cand && cand.length <= 80 && !DATE_RANGE_RE.test(cand)) company = cand;
        }
        companyExpected = false;
        continue;
      }

      if (!role) {
        const headerPeriod = findPeriod(line);
        if (headerPeriod && !period) period = headerPeriod;
        const parsed = splitRoleCompany(line);
        role = parsed.role;
        company = parsed.company;
        companyExpected = !company;
        continue;
      }

      if (companyExpected) {
        // Second line after the role: a company name (not a sentence).
        if (line.length <= 80 && !/[.!?]$/.test(line)) {
          company = clean(line);
          companyExpected = false;
          continue;
        }
        companyExpected = false;
      }

      descParts.push(line);
    }

    if (role) {
      items.push({
        role: clean(role),
        company: clean(company),
        period,
        location: clean(location),
        description: clean(descParts.join(" ")),
      });
    }
  }
  return items;
}

function splitRoleCompany(line: string): { role: string; company: string } {
  const text = clean(line.replace(DATE_RANGE_RE, ""));
  if (!text) return { role: "", company: "" };
  // "Coordinador de Almacén | Logística Express S.A. de C.V."
  if (text.includes("|")) {
    const [r, ...rest] = text.split("|");
    return { role: clean(r), company: clean(rest.join(" ").replace(DATE_RANGE_RE, "")) };
  }
  // "Gerente de Ventas – Grupo Comercial ABC"
  const dash = text.split(/\s+[–—-]\s+/);
  if (dash.length === 2 && dash[0].length > 1 && dash[1].length > 1) {
    return { role: clean(dash[0]), company: clean(dash[1]) };
  }
  // "Coordinador en Empresa X"
  const enMatch = text.match(/^(.+?)\s+en\s+([A-ZÁÉÍÓÚÑ][\w\s.&,]+)$/i);
  if (enMatch) return { role: clean(enMatch[1]), company: clean(enMatch[2]) };
  return { role: text, company: "" };
}

/* ---------------- education ---------------- */

function parseEducation(lines: string[]): EducationItem[] {
  const items: EducationItem[] = [];
  for (const entry of splitEntries(lines)) {
    let degree = "";
    let school = "";
    let period = "";
    let location = "";
    const descParts: string[] = [];

    // Period: first date range anywhere in the entry, else a single date point.
    const joined = entry.join(" ");
    period = findPeriod(joined);
    if (!period) {
      const point = joined.match(DATE_POINT_RE);
      if (point) period = normalizePeriod(point[0]);
    }

    for (const raw of entry) {
      const line = raw.trim();
      if (!line) continue;
      if (isBullet(line)) {
        descParts.push(stripBullet(line));
        continue;
      }
      if (!degree) {
        // "Licenciatura en Negocios Internacionales y Logística"
        degree = clean(line.replace(DATE_RANGE_RE, "").replace(DATE_POINT_RE, ""));
        continue;
      }
      if (!school) {
        // "Universidad Nacional Autónoma de México (UNAM) | 2015 – 2019 | Cédula..."
        const segments = line.split("|").map((s) => clean(s.replace(DATE_RANGE_RE, "").replace(DATE_POINT_RE, ""))).filter(Boolean);
        if (segments.length > 0) {
          school = segments[0];
          const rest = segments.slice(1).filter((s) => !/^\d{4}/.test(s));
          if (rest.length > 0) descParts.push(rest.join(" "));
          continue;
        }
      }
      // Any other line that is not the period itself goes to the description.
      const withoutDates = clean(line.replace(DATE_RANGE_RE, "").replace(DATE_POINT_RE, ""));
      if (withoutDates && withoutDates !== school && withoutDates !== degree) {
        descParts.push(withoutDates);
      }
    }

    if (degree || school) {
      items.push({
        degree: clean(degree),
        school: clean(school),
        period,
        location,
        description: clean(dedupe(descParts).join(" ")),
      });
    }
  }
  return items;
}

/* ---------------- skills / languages ---------------- */

const KNOWN_LANGUAGES: Array<[string, string]> = [
  ["inglés", "Inglés"],
  ["español", "Español"],
  ["francés", "Francés"],
  ["alemán", "Alemán"],
  ["italiano", "Italiano"],
  ["portugués", "Portugués"],
  ["chino", "Chino"],
  ["mandarín", "Mandarín"],
  ["japonés", "Japonés"],
  ["coreano", "Coreano"],
  ["ruso", "Ruso"],
  ["holandés", "Holandés"],
  ["sueco", "Sueco"],
  ["árabe", "Árabe"],
  ["hindi", "Hindi"],
  ["náhuatl", "Náhuatl"],
];

const LEVEL_WORDS =
  /\b(nativo|nativa|fluido|fluida|avanzado|avanzada|intermedio|intermedia|intermedio-avanzado|intermedio avanzado|básico|básica|básico-avanzado|principiante|conversacional|profesional|C2|C1|B2|B1|A2|A1)\b/i;

function extractLanguage(item: string): LanguageItem | null {
  const lower = stripAccents(item.toLowerCase());
  for (const [key, proper] of KNOWN_LANGUAGES) {
    const keyNorm = stripAccents(key);
    const idx = lower.indexOf(keyNorm);
    if (idx === -1) continue;
    // Language must lead the item ("Inglés intermedio (B2)"), not hide inside
    // another word ("English" inside "English Literature" is fine too, but a
    // trailing mention like "clases de inglés" is not a language line).
    if (idx > 12) continue;
    let rest = clean(item.slice(0, idx) + item.slice(idx + keyNorm.length));
    const paren = rest.match(/\(([^)]+)\)/);
    let level = "";
    if (paren) {
      level = clean(paren[1]);
      rest = clean(rest.replace(paren[0], ""));
    }
    if (!level) {
      const m = rest.match(LEVEL_WORDS);
      level = m ? m[0] : clean(rest.replace(/^[-–—:,\s]+/, ""));
    } else if (rest) {
      // "Inglés intermedio-avanzado (B2)" -> level "intermedio-avanzado (B2)"
      level = `${clean(rest.replace(/^[-–—:,\s]+/, ""))} (${level})`;
    }
    return { name: proper, level: clean(level).replace(/^[-–—:,\s]+/, "") };
  }
  return null;
}

function parseSkills(lines: string[]): { skills: string[]; languages: LanguageItem[] } {
  const raw: string[] = [];
  for (const line of lines) {
    const text = stripBullet(line.trim());
    if (!text) continue;
    // Split on commas/semicolons/bullets outside parentheses, and on " y "
    // only between short items is risky — commas are the reliable separator.
    for (const part of splitOutsideParens(text, /[,;•·]/)) {
      const item = clean(part.replace(/^[-–—]\s*/, ""));
      if (item && item.length <= 70) raw.push(item);
    }
  }
  const skills: string[] = [];
  const languages: LanguageItem[] = [];
  for (const item of dedupe(raw)) {
    const lang = extractLanguage(item);
    if (lang) {
      if (!languages.some((l) => l.name === lang.name)) languages.push(lang);
    } else {
      skills.push(item);
    }
  }
  return { skills, languages };
}

function parseLanguages(lines: string[]): LanguageItem[] {
  const out: LanguageItem[] = [];
  for (const raw of lines) {
    const line = stripBullet(raw.trim());
    if (!line) continue;
    const paren = line.match(/\(([^)]+)\)/);
    let parenLevel = "";
    let name = line;
    if (paren) {
      parenLevel = clean(paren[1]);
      name = clean(line.replace(paren[0], ""));
    }
    // "Inglés — Avanzado" / "Inglés: Avanzado" -> name "Inglés", level "Avanzado"
    const parts = name.split(/\s*[—–\-:|]\s*/).map((p) => clean(p)).filter(Boolean);
    let level = "";
    if (parts.length > 1) {
      name = parts[0];
      level = parts.slice(1).join(" ");
    }
    if (!level) {
      // "Español nativo" / "Inglés avanzado"
      const m = name.match(/^(.*?)\s+(nativo|nativa|fluido|fluida|avanzado|avanzada|intermedio|intermedia|básico|básica|principiante|conversacional)$/i);
      if (m) {
        name = m[1];
        level = m[2];
      }
    }
    if (parenLevel) level = level ? `${level} (${parenLevel})` : parenLevel;
    name = clean(name.replace(/^[-–—]\s*/, ""));
    if (!name || name.length > 40) continue;
    // Title-case the language name if it came in lowercase.
    name = name.charAt(0).toUpperCase() + name.slice(1);
    if (!out.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
      out.push({ name, level: clean(level) });
    }
  }
  return out;
}

/* ---------------- certifications / projects ---------------- */

function parseCertifications(lines: string[]): CertItem[] {
  const out: CertItem[] = [];
  for (const raw of lines) {
    const line = stripBullet(raw.trim());
    if (!line) continue;
    const year = findYear(line);
    const withoutYear = clean(line.replace(YEAR_RE, ""));
    const segments = withoutYear.split(/\s*[|—–]\s*|\s+-\s+/).map((s) => clean(s)).filter(Boolean);
    if (segments.length === 0) continue;
    out.push({
      name: segments[0],
      issuer: segments.slice(1).join(" - "),
      year,
    });
  }
  return out;
}

function parseProjects(lines: string[]): ProjectItem[] {
  const items: ProjectItem[] = [];
  for (const entry of splitEntries(lines)) {
    const nonEmpty = entry.map((l) => l.trim()).filter(Boolean);
    if (nonEmpty.length === 0) continue;
    const name = clean(stripBullet(nonEmpty[0]).replace(DATE_RANGE_RE, ""));
    const rest = nonEmpty.slice(1).join(" ");
    const linkMatch = rest.match(URL_RE);
    const period = findPeriod(rest);
    const description = clean(
      rest
        .replace(URL_RE, "")
        .replace(DATE_RANGE_RE, "")
        .replace(/\s*[|]\s*/g, " "),
    );
    if (name) {
      items.push({ name, description, link: linkMatch ? linkMatch[0] : "", period });
    }
  }
  return items;
}

/* ---------------- header / personal details ---------------- */

function parseHeader(header: string[], fullText: string): {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
} {
  const email = fullText.match(EMAIL_RE)?.[0] ?? "";

  // Phone: prefer the header/contact lines so a year range like 2019-2022
  // is never mistaken for a phone number.
  let phone = "";
  const phoneFrom = (text: string): string => {
    const m = text.match(PHONE_RE);
    if (!m) return "";
    const cand = m[0];
    if (/^(19|20)\d{2}\s*[-–—]\s*(19|20)\d{2}$/.test(cand.trim())) return "";
    return cand.trim();
  };
  for (const line of header) {
    phone = phoneFrom(line);
    if (phone) break;
  }
  if (!phone) phone = phoneFrom(fullText);

  const website = fullText.match(URL_RE)?.[0]?.replace(/[.,)]+$/, "") ?? "";

  // Location: a contact-line segment naming a known city, else the city
  // regex over the whole text. Never default to a made-up city.
  let location = "";
  for (const line of header) {
    if (!line.includes("|") && !/tel/i.test(line)) continue;
    for (const seg of line.split(/[|,]/)) {
      const s = clean(seg.replace(/^(tel|teléfono|telefono|cel|móvil|movil)\s*:?\s*/i, ""));
      if (s && CITY_RE.test(s) && !/@/.test(s) && !/^\d/.test(s)) {
        location = s;
        break;
      }
    }
    if (location) break;
  }
  if (!location) {
    const m = fullText.match(CITY_RE);
    if (m) location = m[0];
  }

  // Name: first header line that looks like a person name.
  let fullName = "";
  for (const line of header) {
    const t = line.trim();
    if (!t || t.length > 60 || /@|https?:|www\.|tel/i.test(t) || /\|/.test(t)) continue;
    if (/^[\p{L} .'\-]+$/u.test(t) && t.split(/\s+/).length >= 2) {
      fullName = t;
      break;
    }
  }
  if (!fullName) {
    const first = header.find((l) => l.trim() && !/@/.test(l) && l.trim().length < 50);
    if (first) fullName = first.trim();
  }

  // Headline: the short title-like line after the name (contact lines are
  // skipped, not treated as the headline).
  let headline = "";
  if (fullName) {
    const nameIdx = header.findIndex((l) => l.trim() === fullName);
    for (let i = nameIdx + 1; i < header.length; i++) {
      const t = header[i].trim();
      if (!t) continue;
      if (/@|https?:|www\.|tel/i.test(t) || /\|/.test(t)) continue;
      if (DATE_RANGE_RE.test(t)) break;
      if (t.length >= 3 && t.length <= 90 && !/^\d/.test(t)) {
        headline = t;
      }
      break;
    }
  }

  return { fullName, headline, email, phone, location, website };
}

/* ---------------- main entry ---------------- */

export function parseResumeText(text: string): ParsedResume {
  const lines = text.split("\n").map((l) => l.trim());
  const { header, sections } = splitSections(lines);
  const fullText = lines.join("\n");
  const personal = parseHeader(header, fullText);

  const summaryLines = sections.summary ?? [];
  const summary = clean(summaryLines.map((l) => stripBullet(l)).join(" "));

  const experience = parseExperience(sections.experience ?? []);
  const education = parseEducation(sections.education ?? []);
  const skillRes = parseSkills(sections.skills ?? []);
  const sectionLanguages = parseLanguages(sections.languages ?? []);
  const languages = dedupeLanguages([...sectionLanguages, ...skillRes.languages]);
  const certifications = parseCertifications(sections.certifications ?? []);
  const projects = parseProjects(sections.projects ?? []);

  return {
    fullName: personal.fullName,
    headline: personal.headline,
    email: personal.email,
    phone: personal.phone,
    location: personal.location,
    website: personal.website,
    summary,
    experience,
    education,
    skills: skillRes.skills,
    projects,
    languages,
    certifications,
  };
}

function dedupeLanguages(items: LanguageItem[]): LanguageItem[] {
  const seen = new Set<string>();
  const out: LanguageItem[] = [];
  for (const it of items) {
    const k = it.name.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(it);
    }
  }
  return out;
}
