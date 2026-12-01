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
 * expiry when known). The Bizzarro listing expires 2026-12-03 and must
 * be replaced in the next refresh. Re-verify every applyUrl before any
 * refresh — Computrabajo/OCC pages go stale without warning.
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
    id: "atento-asesor-telefonico-vespertino-mty",
    title: "Asesor Telefónico Atención Al Cliente Sin Experiencia - Vespertino",
    company: "Atento Servicios SA de CV",
    city: "monterrey",
    category: "atencion-clientes",
    salaryMin: 11600,
    salaryMax: 11600,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asesor-telefonico-atencion-al-cliente-sin-experiencia-vespertino-en-monterrey-b9bb578d6b2f3a7861373e686dcf3405",
    source: "Computrabajo",
  },
  {
    id: "atento-agente-telefonico-aeropuerto-cdmx",
    title: "¡Sin experiencia! Agente telefónico - Metro Aeropuerto L1",
    company: "Atento Servicios SA de CV",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 9583,
    salaryMax: 9583,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-sin-experiencia-agente-telefonico-metro-aeropuerto-l1-en-venustiano-carranza-836e24b7dfc18cd161373e686dcf3405",
    source: "Computrabajo",
  },
  {
    id: "teleperformance-bilingue-gdl",
    title: "Atención al Cliente Bilingüe Sin Experiencia - Horario Flexible",
    company: "Teleperformance",
    city: "guadalajara",
    category: "atencion-clientes",
    salaryMin: null,
    salaryMax: 17000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia (inglés requerido)",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-atencion-al-cliente-bilingue-sin-experiencia-horario-flexible-en-guadalajara-85e73fdca970b60c61373e686dcf3405",
    source: "Computrabajo",
  },
  {
    id: "atento-atencion-clientes-inmediata-mty",
    title: "Atencion a Clientes Sin Experiencia / Call Center - Contratacion Inmediata",
    company: "Atento Servicios SA de CV",
    city: "monterrey",
    category: "atencion-clientes",
    salaryMin: 11600,
    salaryMax: 11600,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-atencion-a-clientes-sin-experiencia-call-center-contratacion-inmediata-en-monterrey-a85fcd091bcef13461373e686dcf3405",
    source: "Computrabajo",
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
    id: "bizzarro-asesora-ventas-mty",
    title: "Asesora de ventas (joyería, sucursal Galerías Monterrey)",
    company: "Joyerías Bizzarro",
    city: "monterrey",
    category: "ventas",
    salaryMin: 10500,
    salaryMax: 10500,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-11-03",
    expiresAt: "2026-12-03",
    applyUrl:
      "https://ciudadtrabajo.com.mx/vacante/asesora-de-ventas-joyeria-galerias-monterrey-370001",
    source: "Adzuna MX",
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
    id: "cva-auxiliar-almacen-mty",
    title: "Auxiliar de almacén - Sin experiencia",
    company: "Grupo CVA S.A. de C.V.",
    city: "monterrey",
    category: "operaciones",
    salaryMin: 11000,
    salaryMax: 11000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-01",
    expiresAt: "2026-12-31",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-auxiliar-de-almacen-sin-experiencia-en-monterrey-7F6E53BA0CF5893E61373E686DCF3405",
    source: "Computrabajo",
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
] as const;

/** Listings that have not expired yet (dates are ISO yyyy-mm-dd). */
export function getActiveJobs(today = new Date().toISOString().split("T")[0]): JobListing[] {
  return CURATED_JOBS.filter((job) => job.expiresAt >= today);
}
