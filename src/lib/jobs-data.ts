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
 * Refresh 2026-12-10: removed 4 (Nexa Desks CDMX, Teleperformance CDMX,
 * Kelly/Mercado Libre Mty, Atento Ejecutivo Bancario CDMX — all 4
 * Computrabajo links now redirect to generic search pages = offers gone),
 * added 4 verified (Atento Atención al Cliente Bancaria CDMX $9,967 base,
 * Grupo Axo/Promoda Mty $9,585, Megacable internet GDL $9,451, Grupo CVA
 * Asesor Ventas Jr TI Mty $13,000). OCC Atento Mty re-verified in live
 * browser (title/company/salary match); other 10 re-verified by direct
 * fetch (offer page with matching title/salary) + search-index
 * corroboration. Rejected: Atento Bancarios CDMX, Pentafon CDMX, VNA Vento
 * GDL — links also redirect to generic search pages. Spare verified for
 * next refresh: Grupo Autofin vendedor GDL $18,000 (medio tiempo).
 * Refresh 2026-12-24: removed 8 (Gayosso asesor Mty, Atento Bancaria
 * CDMX, LIDS Galerías Mty, Grupo Axo/Promoda Mty, Grupo CVA Mty — all 5
 * Computrabajo links now redirect to generic search pages = offers
 * gone; C&A GDL and Megacable vendedor GDL expired 2026-12-20;
 * Dportenis GDL expired 2026-12-23), added 8 verified (Pentafon CDMX
 * $12,700; Joyerías Bizzarro Mty $10,500; First Cash Mty $10,631;
 * Grupo EAI/LIDS Valle Oriente Mty $12,900; Gayosso call center Mty
 * $9,451; Grupo Trusot GDL $16,400; Megacable punto de venta Zapopan
 * $10,396; EPIQO asesor de ventas GDL $13,000). Kept listings
 * re-verified 2026-12-24 by direct fetch (offer page, matching
 * title/salary); OCC Atento Mty and TO+HA CDMX return 403 to direct
 * fetch (bot wall) and were re-verified in live browser. Note:
 * Pentafon link redirected to a generic search page on 2026-12-23
 * evening but was back on its offer page 3/3 checks on 2026-12-24.
 * Spare verified for next refresh: Atento vespertino CDMX (base
 * $9,966), Pentafon Polanco CDMX $9,462.
 * Prep 2026-12-27 for Mon 28 Dec refresh (24 Dec file never pushed):
 * re-checked all 15 prepared listings + 2 spares by direct fetch.
 * Trusot GDL $16,400 now redirects to generic search = offer gone;
 * Megacable internet GDL expires 2026-12-27 and the two Atento CDMX
 * listings expire 2026-12-28, so all four are replaced here by
 * verified-live listings: Atento vespertino CDMX ($9,966 base /
 * $11,000 shown), Pentafon Polanco CDMX $9,462, Cristal Joyas
 * Zapopan $12,680 (posted 2026-12-21), La Casa de las Carcasas
 * Zapopan $9,400 (posted 2026-12-23). Other 11 kept listings matched
 * title/salary on their offer pages 2026-12-27, except OCC Atento
 * Mty and TO+HA CDMX (403 bot wall to direct fetch, as on 24 Dec).
 * Still expiring 2026-12-31: Grupo Martí GDL and OCC Atento Mty.
 * Refresh 2026-12-31: removed 3 expiring within 4 days (OCC Atento
 * Monterrey $10,994-$11,500 and Grupo Marti GDL $9,630 expiring
 * 2026-12-31; Megacable punto de venta Zapopan $10,396 expiring
 * 2027-01-01), added 3 verified on OCC live offer pages 2026-12-31
 * (DIASALUD asesora de ventas Monterrey $12,000-$15,000, posted
 * 2026-12-30; GALOJAL asesor de ventas Zapopan $9,500-$14,000,
 * posted 2026-12-30; Seres Leading vendedora de piso Guadalajara
 * $10,000, posted 2026-12-28). Kept 12: TO+HA (vacantescdmx) and ManpowerGroup
 * (ciudadtrabajo) re-verified live 2026-12-31; Computrabajo
 * returned a site-wide 403 bot wall in the live browser (same as
 * 28 Dec), so its 10 kept listings could not be re-opened live --
 * title/salary corroborated against indexed offer pages where
 * available, none expired. Spares verified live on OCC 2026-12-31:
 * MEDSHOP auxiliar de almacen Monterrey $12,000-$15,000; VF Outdoor
 * vendedor de piso Guadalajara $9,480; Adecco promotor Guadalajara
 * $11,000-$11,500.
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
    id: "pentafon-agente-atencion-clientes-cdmx",
    title: "Agente de Atencion a Clientes Call Center Opciones a Home Office",
    company: "Pentafon Contact Center & BPO",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 12700,
    salaryMax: 12700,
    salaryCurrency: "MXN",
    type: "Por horas",
    experience: "Sin experiencia",
    postedAt: "2026-12-09",
    expiresAt: "2027-01-08",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-agente-de-atencion-a-clientes-call-center-opciones-a-home-office-varios-horarios-con-o-sin-experiencia-en-miguel-hidalgo-EE6E32F2894138CE61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "bizzarro-asesora-ventas-esfera-mty",
    title: "Asesora de ventas sin experiencia - Esfera Monterrey",
    company: "Joyerías Bizzarro",
    city: "monterrey",
    category: "ventas",
    salaryMin: 10500,
    salaryMax: 10500,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-10",
    expiresAt: "2027-01-09",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asesora-de-ventas-sin-experiencia-esfera-monterrey-en-monterrey-75DF23DDF8A80C8F61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "firstcash-asociado-ventas-mty",
    title: "Asociado de ventas (sin experiencia, te capacitamos) - Monterrey",
    company: "First Cash",
    city: "monterrey",
    category: "ventas",
    salaryMin: 10631,
    salaryMax: 10631,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia",
    postedAt: "2026-12-08",
    expiresAt: "2027-01-07",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asociado-de-ventas-sin-experiencia-te-capacitamos-monterrey-en-monterrey-FF2894CA48A190F561373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "eai-lids-valle-oriente-mty",
    title: "Vendedor/a Con o Sin Experiencia - LIDS Galerías Valle Oriente",
    company: "Grupo EAI",
    city: "monterrey",
    category: "ventas",
    salaryMin: 12900,
    salaryMax: 12900,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Con o sin experiencia",
    postedAt: "2026-12-15",
    expiresAt: "2027-01-14",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-vendedora-con-o-sin-experiencia-en-monterrey-8BA01CA288C209F261373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "gayosso-ejecutivo-call-center-mty",
    title: "Ejecutivo call center / Asesor ventas telefónico - Fines de Semana libres",
    company: "GAYOSSO",
    city: "monterrey",
    category: "ventas",
    salaryMin: 9451,
    salaryMax: 9451,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia necesaria",
    postedAt: "2026-12-12",
    expiresAt: "2027-01-11",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-ejecutivo-call-center-telemarkting-fines-de-semana-libres-asesor-ventas-telefonico-en-monterrey-1A866EEFF227573561373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "epiqo-asesor-ventas-gdl",
    title: "Asesor de ventas - Ventas",
    company: "EPIQO",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 13000,
    salaryMax: 13000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Menos de 1 año de experiencia",
    postedAt: "2026-12-18",
    expiresAt: "2027-01-17",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asesor-de-ventas-ventas-en-guadalajara-B977F4682274209361373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "atento-vespertino-cdmx",
    title: "Atención a clientes sin experiencia necesaria / horario vespertino 12 pm a 8 pm",
    company: "Atento Servicios SA de CV",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 9966,
    salaryMax: 11000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia necesaria",
    postedAt: "2026-12-08",
    expiresAt: "2027-01-07",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-atencion-a-clientes-sin-experiencia-necesaria-horario-vespertino-12-pm-a-8-pm-en-cuauhtemoc-44884DD6E567CFAC61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "pentafon-polanco-cdmx",
    title: "Asesor Telefonico Atencion a Clientes Polanco Sin Experiencia",
    company: "Pentafon Contact Center & BPO",
    city: "cdmx",
    category: "atencion-clientes",
    salaryMin: 9462,
    salaryMax: 9462,
    salaryCurrency: "MXN",
    type: "Medio tiempo",
    experience: "Sin experiencia",
    postedAt: "2026-12-16",
    expiresAt: "2027-01-15",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asesor-telefonico-atencion-a-clientes-polanco-sin-experiencia-en-miguel-hidalgo-24357BEE814D8B3D61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "cristal-joyas-asesor-ventas-zapopan",
    title: "Asesor de Ventas - Galerías Guadalajara",
    company: "Cristal Joyas",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 12680,
    salaryMax: 12680,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Sin experiencia previa",
    postedAt: "2026-12-21",
    expiresAt: "2027-01-20",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-asesor-de-ventas-galerias-guadalajara-en-zapopan-6A7DC2E494B9D66661373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "casa-carcasas-promotor-zapopan",
    title: "Promotor Medio Tiempo / Guadalajara / Temporada",
    company: "La Casa de las Carcasas",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 9400,
    salaryMax: 9400,
    salaryCurrency: "MXN",
    type: "Medio tiempo",
    experience: "Sin experiencia",
    postedAt: "2026-12-23",
    expiresAt: "2027-01-22",
    applyUrl:
      "https://mx.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-promotor-medio-tiempo-gudalajara-temporada-atractivo-sueldo-base--comisiones-bonos--pago-semanal-en-zapopan-EA96D86CDBB8F29A61373E686DCF3405",
    source: "Computrabajo",
  },
  {
    id: "diasalud-asesora-ventas-mty",
    title: "Asesora de Ventas",
    company: "DIASALUD",
    city: "monterrey",
    category: "ventas",
    salaryMin: 12000,
    salaryMax: 15000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "Experiencia en ventas y atención a clientes",
    postedAt: "2026-12-30",
    expiresAt: "2027-01-29",
    applyUrl: "https://www.occ.com.mx/empleo/oferta/21510799",
    source: "OCC",
  },
  {
    id: "galojal-asesor-ventas-zapopan",
    title: "Asesor de ventas",
    company: "GALOJAL",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 9500,
    salaryMax: 14000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "No especificada",
    postedAt: "2026-12-30",
    expiresAt: "2027-01-29",
    applyUrl: "https://www.occ.com.mx/empleo/oferta/21510738",
    source: "OCC",
  },
  {
    id: "seres-leading-vendedora-piso-gdl",
    title: "Vendedora de piso",
    company: "Seres Leading",
    city: "guadalajara",
    category: "ventas",
    salaryMin: 10000,
    salaryMax: 10000,
    salaryCurrency: "MXN",
    type: "Tiempo completo",
    experience: "No especificada",
    postedAt: "2026-12-28",
    expiresAt: "2027-01-27",
    applyUrl: "https://www.occ.com.mx/empleo/oferta/21508599",
    source: "OCC",
  },
] as const;

/** Listings that have not expired yet (dates are ISO yyyy-mm-dd). */
export function getActiveJobs(today = new Date().toISOString().split("T")[0]): JobListing[] {
  return CURATED_JOBS.filter((job) => job.expiresAt >= today);
}
