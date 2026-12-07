/**
 * Curated job listings for the public /empleos test page.
 *
 * Source of truth for the MVP jobs board. Every listing here was
 * individually verified by opening its apply URL and confirming the
 * company, salary and that the role is still listed:
 * - Real company name (no undisclosed-company listings).
 * - Salary always shown in MXN (single figure = min and max equal,
 *   "up to" figure = salaryMin null).
 * - No invented companies, salaries or apply links.
 *
 * Maintenance: listings expire 30 days after posting (or on their real
 * expiry when known). Re-verify every applyUrl before any refresh —
 * Computrabajo/OCC pages go stale without warning.
 * Refresh 2026-12-03: removed 6 (Bizzarro expired 2026-12-03; 5
 * Computrabajo links now redirect to generic search pages = offers
 * gone), added 8 verified. Computrabajo blocked live-browser checks
 * with a site-wide 403 bot wall during this refresh; verification was
 * via direct fetch (offer page with matching title/salary/canonical)
 * + search-index corroboration.
 * Refresh 2026-12-07: removed 1 (Price Shoes GDL — Computrabajo link now
 * redirects to a generic search page = offer gone), added 3 verified
 * (Atento bancario CDMX, Grupo Martí GDL, LIDS Mty). OCC listing
 * re-verified in live browser; other 11 re-verified by direct fetch
 * (offer page with matching title/salary/canonical) + search-index
 * corroboration. Activa Talk / Pentafon / Grupo CVA candidates rejected —
 * their links also redirect to generic search pages.
 */

export type JobCategory = "ventas" | "atencion-clientes" | "operaciones";
export type JobCity = "cdmx" | "monterrey" | "guadalajara";

export interface JobListing {
  id: string;
  title: string;
  company: string;
  city: JobCity;
  category: JobCategory;
  salaryMin: number | null;
  salaryMax: number;
  salaryCurrency: "MXN";
  type: string;
  experience: string;
  postedAt: string;
  expiresAt: string;
  applyUrl: string;
  source: string;
}

export const CURATED_JOBS: readonly JobListing[] = [
  {
    id: "atento-call-center-mty",
    title: "Atención a clientes Call Center Sin experiencia",
    company: "Atento Servicios, S.A. de C.V.",
    city: "monterrey",
    category: "atencion-clientes",
    salaryMin: 10994,
    salaryMax: 11500,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-24",
    expiresAt: "2026-12-31",
    applyUrl: "https://www.occ.com.mx/empleo/oferta/21414341-atencion-a-clien",
    source: "OCC",
  },
  {
    id: "gayosso-asesor-comercial-mty",
    title: "Asesor comercial trabajo en campo - no es necesaria la experiencia en ventas",
    company: "GAYOSSO",
    city: "monterrey",
    category: "ventas",
    salaryMin: 12000,
    salaryMax: 12000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia en ventas",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asesor-comercial-trabajo-en-campo-no-es-necesaria-la-experiencia-en-ventas-en-monterrey-F50DC1787B450A0361373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "ca-vendedor-multifuncional-gdl",
    title: "Vendedor Multifuncional",
    company: "C&A MEXICO",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 11000,
    salaryMax: 15000,
    salaryCurrency: "MXN",
    type: "No especificado",
    experience: "Experiencia no indispensable",
    postedAt: "2026-11-19",
    expiresAt: "2026-12-20",
    applyUrl: "https://ciudadtrabajo.com.mx/vacante/vendedor-multifuncional-471936",
    source: "Careerjet MX",
  },
  {
    id: "toha-auxiliar-almacen-cdmx",
    title: "Auxiliar de Almacén",
    company: "TO+HA",
    city: "cdmx",
    category: "operaciones",
    salaryMin: 7000,
    salaryMax: 9000,
    salaryCurrency: "MXN",
    type: "Medio tiempo",
    experience: "Experiencia no indispensable",
    postedAt: "2026-11-30",
    expiresAt: "2027-03-30",
    applyUrl: "https://www.vacantescdmx.com.mx/auxiliar-de-almacn-162/",
    source: "vacantescdmx.com.mx",
  },
  {
    id: "manpower-auxiliar-almacen-cuajimalpa",
    title: "Auxiliar de almacen con o sin experiencia",
    company: "ManpowerGroup",
    city: "cdmx",
    category: "operaciones",
    salaryMin: 10460,
    salaryMax: 10460,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Con o sin experiencia",
    postedAt: "2026-11-18",
    expiresAt: "2027-01-17",
    applyUrl:
      "https://ciudadtrabajo.com.mx/vacante/auxiliar-de-almacen-con-o-sin-experiencia-cuajimalpa-contratacion-inmediata-538107",
    source: "Computrabajo",
  },
  {
    id: "atento-atencion-clientes-cdmx",
    title: "Atención a clientes Call Center - Sin Experiencia",
    company: "Atento Servicios SA de CV",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 9966,
    salaryMax: 9966,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-28",
    expiresAt: "2026-12-28",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-atencion-a-clientes-call-center-sin-experiencia-en-venustiano-carranza-A22901A72EB4BE9461373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "atento-agentes-telefonicos-matutino-cdmx",
    title: "Agentes Telefónicos / Sin Experiencia / Turno Matutino / ATC - CDMX Centro",
    company: "Atento Servicios SA de CV",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 9500,
    salaryMax: 9500,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-28",
    expiresAt: "2026-12-28",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-agentes-telefonicos--sin-experiencia-turno-matutino-atc-cdmx-centro-en-cuauhtemoc-B6A7231F0A8790B861373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "nexa-call-center-cdmx",
    title: "Call Center /Sin experiencia atención a clientes, meseros, recepcionistas - asesor telefónico L a V",
    company: "Nexa Desks",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 11000,
    salaryMax: 11000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-18",
    expiresAt: "2026-12-18",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-call-center-sin-experiencia-atencion-a-clientes-meseros-recepcionistas-asesor-telefonico-l-a-v-en-cuauhtemoc-93EDF1D875AE4E9E61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "teleperformance-atencion-cliente-cdmx",
    title: "Atención al Cliente - Sin Experiencia",
    company: "Teleperformance",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 10000,
    salaryMax: 10000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-26",
    expiresAt: "2026-12-26",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-atencion-al-cliente-sin-experiencia-en-iztapalapa-8E7FBE77E3B2552961373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "dportenis-asesor-ventas-gdl",
    title: "Asesor de ventas - Guadalajara, Plaza Vía viva",
    company: "Grupo Dportenis",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 10500,
    salaryMax: 10500,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-23",
    expiresAt: "2026-12-23",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asesor-de-ventas-guadalajara-plaza-via-viva-en-guadalajara-741C1320D387CB7361373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "megacable-vendedor-gdl",
    title: "Vendedor sin experiencia sueldo base+comisiones sin tope",
    company: "Megacable",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 9400,
    salaryMax: 9400,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia en ventas",
    postedAt: "2026-11-20",
    expiresAt: "2026-12-20",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-vendedor-sin-experiencia-sueldo-basecomisiones-sin-tope-en-guadalajara-08F0608D1768D23F61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "kelly-auxiliar-almacen-mty",
    title: "Auxiliar de almacen - Sin experiencia / Zona Monterrey",
    company: "Kelly",
    city: "monterrey",
    category: "operaciones",
    salaryMin: 14010,
    salaryMax: 14010,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-23",
    expiresAt: "2026-12-23",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-auxiliar-de-almacen-sin-experiencia-zona-monterrey-en-monterrey-0CD310B9CA78C2E861373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "atento-ejecutivo-bancario-cdmx",
    title: "Ejecutivo Telefónico Bancario Atención a Clientes Sin Experiencia",
    company: "Atento Servicios SA de CV",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 9966,
    salaryMax: 9966,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-ejecutivo-telefonico-bancario-atencion-a-clientes-sin-experiencia-atencion-al-cliente-en-cuauhtemoc-0313D44AE2B49E7A61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "marti-vendedor-comisionista-gdl",
    title: "Vendedor Comisionista sin experiencia - Plaza México",
    company: "Grupo Martí",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 9630,
    salaryMax: 9630,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-vendedor-comisionista-sin-experiencia-plaza-mexico-en-guadalajara-29A5221DD39833BD61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "lids-vendedor-mty",
    title: "Vendedor - LIDS Galerías Monterrey",
    company: "Grupo EAI",
    city: "monterrey",
    category: "ventas",
    salaryMin: 9800,
    salaryMax: 9800,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-27",
    expiresAt: "2026-12-27",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-vendedor-lids-galerias-monterrey-en-monterrey-1F8FCC11D87E58BB61373E686DCF3405",
    source: "Computrabajo",
  },
] as const;

/** Listings that have not expired yet (dates are ISO yyyy-mm-dd). */
export function getActiveJobs(today = new Date().toISOString().split("T")[0]): JobListing[] {
  return CURATED_JOBS.filter((job) => job.expiresAt >= today);
}
