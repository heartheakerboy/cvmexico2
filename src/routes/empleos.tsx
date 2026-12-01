import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Briefcase,
  Building2,
  CalendarDays,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  Search,
} from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/lib/settings";
import { getMetaTranslation } from "@/lib/i18n/config";
import { trackEvent } from "@/lib/track";
import {
  getActiveJobs,
  type JobCategory,
  type JobCity,
  type JobListing,
} from "@/lib/jobs-data";

export const Route = createFileRoute("/empleos")({
  head: () => ({
    meta: [
      { title: getMetaTranslation("jobs.metaTitle") },
      {
        name: "description",
        content: getMetaTranslation("jobs.metaDesc"),
      },
      { property: "og:title", content: getMetaTranslation("jobs.metaTitle") },
      {
        property: "og:description",
        content: getMetaTranslation("jobs.metaDesc"),
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://www.cvai.com.mx/empleos" },
    ],
    links: [{ rel: "canonical", href: "https://www.cvai.com.mx/empleos" }],
  }),
  component: EmpleosPage,
});

const CITIES: JobCity[] = ["cdmx", "monterrey", "guadalajara"];
const CATEGORIES: JobCategory[] = ["ventas", "atencion-clientes", "operaciones"];

function formatSalary(job: JobListing, upToLabel: string, perMonth: string): string {
  const fmt = new Intl.NumberFormat("es-MX");
  if (job.salaryMin === null) {
    return `${upToLabel} $${fmt.format(job.salaryMax)} MXN${perMonth}`;
  }
  if (job.salaryMin === job.salaryMax) {
    return `$${fmt.format(job.salaryMin)} MXN${perMonth}`;
  }
  return `$${fmt.format(job.salaryMin)} – $${fmt.format(job.salaryMax)} MXN${perMonth}`;
}

function formatDate(d: string): string {
  return new Date(`${d}T00:00:00`).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function EmpleosPage() {
  const { t } = useSettings();
  const [search, setSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState<"all" | JobCity>("all");
  const [selectedCategory, setSelectedCategory] = useState<"all" | JobCategory>("all");

  const jobs = useMemo(() => getActiveJobs(), []);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const matchSearch =
        q === "" ||
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q);
      const matchCity = selectedCity === "all" || job.city === selectedCity;
      const matchCategory =
        selectedCategory === "all" || job.category === selectedCategory;
      return matchSearch && matchCity && matchCategory;
    });
  }, [jobs, search, selectedCity, selectedCategory]);

  return (
    <PageShell title={t("jobs.title")} subtitle={t("jobs.subtitle")}>
      <div className="space-y-8">
        {/* Search & filters */}
        <div className="flex flex-col gap-4">
          <div className="relative max-w-md">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("jobs.searchPlaceholder")}
              className="pl-9"
              aria-label={t("jobs.searchPlaceholder")}
            />
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex flex-wrap gap-2">
              <button
                key="all-cities"
                onClick={() => setSelectedCity("all")}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                  selectedCity === "all"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "border border-border bg-card hover:border-primary/50"
                }`}
              >
                {t("jobs.allCities")}
              </button>
              {CITIES.map((city) => (
                <button
                  key={city}
                  onClick={() => setSelectedCity(city)}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                    selectedCity === city
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "border border-border bg-card hover:border-primary/50"
                  }`}
                >
                  {t(`jobs.city.${city}`)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                key="all-categories"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                  selectedCategory === "all"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "border border-border bg-card hover:border-primary/50"
                }`}
              >
                {t("jobs.allCategories")}
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                    selectedCategory === cat
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "border border-border bg-card hover:border-primary/50"
                  }`}
                >
                  {t(`jobs.category.${cat}`)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          {filteredJobs.length} {t("jobs.results")}
        </p>

        {filteredJobs.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <Briefcase className="mx-auto h-8 w-8 text-muted-foreground" />
            <h2 className="mt-4 font-semibold">{t("jobs.emptyTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("jobs.emptyDesc")}</p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {filteredJobs.map((job) => (
              <article
                key={job.id}
                className="flex flex-col rounded-2xl border border-border bg-card p-6"
              >
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">{t(`jobs.category.${job.category}`)}</Badge>
                  <Badge variant="outline">{job.type}</Badge>
                  <Badge variant="outline">{job.experience}</Badge>
                </div>
                <h2 className="mt-4 text-lg leading-snug font-semibold">{job.title}</h2>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Building2 className="h-4 w-4 shrink-0" />
                  {job.company}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4 shrink-0" />
                  {t(`jobs.city.${job.city}`)}
                </p>
                <p className="mt-4 text-xl font-bold">
                  {formatSalary(job, t("jobs.salaryUpTo"), t("jobs.perMonth"))}
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {t("jobs.postedOn")} {formatDate(job.postedAt)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {t("jobs.expiresOn")} {formatDate(job.expiresAt)}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("jobs.source")}: {job.source}
                </p>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <a
                    href={job.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent("job_apply_click", {
                        job_id: job.id,
                        company: job.company,
                      })
                    }
                  >
                    <Button className="w-full gap-2 sm:w-auto">
                      {t("jobs.apply")}
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </a>
                  <Link
                    to="/panel/curriculums"
                    onClick={() =>
                      trackEvent("job_apply_with_cv", { job_id: job.id })
                    }
                  >
                    <Button variant="outline" className="w-full gap-2 sm:w-auto">
                      <FileText className="h-4 w-4" />
                      {t("jobs.applyWithCv")}
                    </Button>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="text-sm text-muted-foreground">{t("jobs.note")}</p>
      </div>
    </PageShell>
  );
}
