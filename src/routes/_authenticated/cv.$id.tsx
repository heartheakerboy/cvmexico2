import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Loader2, Download, Undo2, Redo2, Check, Eye, EyeOff,
  LayoutTemplate, Palette, ListOrdered, FileText, Upload, X, GripVertical, FileDown,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getUploadUrl, confirmUpload } from "@/lib/storage.functions";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  type ResumeDoc, type Design, type Layout, type SectionKey,
  normalizeDoc, normalizeLayout, makeDefaultDesign, defaultLayout,
  SECTION_LABELS, FONT_LABELS, ALL_SECTIONS,
} from "@/lib/resume/types";
import { TEMPLATES, getTemplate } from "@/lib/resume/registry";
import { ResumePreview } from "@/components/resume/resume-preview";
import { ResumePaper } from "@/components/resume/resume-paper";
import { ResumeThumb } from "@/components/resume/resume-thumb";
import { TextField, AreaField, ArrayEditor, TagEditor } from "@/components/resume/editor-fields";
import { AiProvider, AiField, AiSuggestButton, type ResumeAiContext } from "@/components/resume/ai-field";
import { useSettings } from "@/lib/settings";
import { exportToPdf, exportToDocx } from "@/lib/cv-export";
import { logPdfGeneration } from "@/lib/pdf-tracking";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getStaticCityBySlug, getStaticCities } from "@/lib/cities-data";
import { localizeResumeDoc } from "@/lib/cities-helper";
import { JOB_SAMPLES } from "@/lib/resume/job-samples";
import { softwareEngineerSample, nurseSample } from "@/lib/resume/industry-samples";

function getSampleForTemplate(templateId: string): ResumeDoc {
  if (templateId in JOB_SAMPLES) return JOB_SAMPLES[templateId];
  if (templateId === "tech-software-engineer") return softwareEngineerSample;
  if (templateId === "health-nurse") return nurseSample;
  return softwareEngineerSample;
}

// FIX-19: language-neutral code stored as the default title; translated at render.
const DEFAULT_RESUME_TITLE = "cv_default";

export const Route = createFileRoute("/_authenticated/cv/$id")({
  head: () => ({ meta: [{ title: "Editar CV | CVAI" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    template: (search.template as string) || undefined,
    city: (search.city as string) || undefined,
  }),
  component: EditorPage,
});

type State = { title: string; template: string; doc: ResumeDoc; design: Design; layout: Layout };
type Tab = "content" | "sections" | "design" | "template";

function EditorPage() {
  const getUploadUrlFn = useServerFn(getUploadUrl);
  const confirmUploadFn = useServerFn(confirmUpload);

  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { t } = useSettings();
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>("content");
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [exporting, setExporting] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const stateRef = useRef<State | null>(null);
  const history = useRef<{ stack: State[]; index: number }>({ stack: [], index: -1 });
  const histTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [, force] = useState(0);

  const search = Route.useSearch() as { template?: string; city?: string };
  const paramTemplate = search.template;
  const paramCity = search.city;

  // Load
  useEffect(() => {
    (async () => {
      const { data: cv, error } = await supabase.from("resumes").select("*").eq("id", id).maybeSingle();
      if (error || !cv) {
        toast.error(t("editor.notFound"));
        navigate({ to: "/panel/curriculums" });
        return;
      }

      // Check if CV is new and empty (default values)
      const isEmpty = !cv.full_name && !cv.summary && (!cv.experience || (cv.experience as any).length === 0);

      let doc: ResumeDoc;
      let tplId = cv.template;

      // Check if user has an imported resume from ATS Checker
      const importedRaw = typeof window !== "undefined" ? localStorage.getItem("cvai_imported_resume") : null;
      let importedDoc: Partial<ResumeDoc> | null = null;
      if (isEmpty && importedRaw) {
        try {
          importedDoc = JSON.parse(importedRaw);
          localStorage.removeItem("cvai_imported_resume");
        } catch (e) {
          console.error("Error parsing imported resume:", e);
        }
      }

      if (isEmpty && importedDoc) {
        doc = normalizeDoc({
          full_name: importedDoc.full_name || cv.full_name || "",
          headline: importedDoc.headline || cv.headline || "",
          photo_url: cv.photo_url ?? "",
          email: importedDoc.email || cv.email || "",
          phone: importedDoc.phone || cv.phone || "",
          location: importedDoc.location || cv.location || "",
          website: importedDoc.website || cv.website || "",
          summary: importedDoc.summary || cv.summary || "",
          experience: (importedDoc.experience || cv.experience || []) as ResumeDoc["experience"],
          education: (importedDoc.education || cv.education || []) as ResumeDoc["education"],
          skills: (importedDoc.skills || cv.skills || []) as string[],
          projects: (importedDoc.projects || cv.projects || []) as ResumeDoc["projects"],
          languages: (importedDoc.languages || cv.languages || []) as ResumeDoc["languages"],
          certifications: (importedDoc.certifications || cv.certifications || []) as ResumeDoc["certifications"],
        });
        toast.success(t("editor.imported"));
      } else if (isEmpty && (paramTemplate || paramCity)) {
        tplId = paramTemplate || cv.template;
        const baseSample = getSampleForTemplate(tplId);
        let localized = baseSample;
        if (paramCity) {
          const cityObj = getStaticCityBySlug(paramCity);
          if (cityObj) {
            localized = localizeResumeDoc(baseSample, cityObj);
          }
        }
        doc = normalizeDoc({
          ...localized,
          photo_url: cv.photo_url ?? "",
          email: cv.email ?? localized.email ?? "",
          phone: cv.phone ?? localized.phone ?? "",
          ...({ citySlug: paramCity } as any)
        });
      } else {
        doc = normalizeDoc({
          full_name: cv.full_name ?? "",
          headline: cv.headline ?? "",
          photo_url: cv.photo_url ?? "",
          email: cv.email ?? "",
          phone: cv.phone ?? "",
          location: cv.location ?? "",
          website: cv.website ?? "",
          summary: cv.summary ?? "",
          experience: (cv.experience as ResumeDoc["experience"]) ?? [],
          education: (cv.education as ResumeDoc["education"]) ?? [],
          skills: (cv.skills as string[]) ?? [],
          ...((cv.extras as Partial<ResumeDoc>) ?? {}),
        });
      }

      const tpl = getTemplate(tplId);
      const savedDesign = cv.design as Partial<Design>;
      const design: Design = { ...makeDefaultDesign(tpl.accent), ...savedDesign };
      const layout = normalizeLayout(cv.layout as Partial<Layout>);
      
      const init: State = { 
        title: cv.title ?? (paramTemplate ? `CV - ${tpl.name}` : DEFAULT_RESUME_TITLE), 
        template: tpl.id, 
        doc, 
        design, 
        layout 
      };

      // Persist the pre-populated values immediately
      if (isEmpty && (paramTemplate || paramCity)) {
        const extras = {
          projects: doc.projects, languages: doc.languages, certifications: doc.certifications,
          awards: doc.awards, references: doc.references, interests: doc.interests, socials: doc.socials,
          citySlug: paramCity
        };
        await supabase.from("resumes").update({
          title: init.title,
          template: init.template,
          full_name: doc.full_name,
          headline: doc.headline,
          email: doc.email,
          phone: doc.phone,
          location: doc.location,
          website: doc.website,
          summary: doc.summary,
          experience: doc.experience,
          education: doc.education,
          skills: doc.skills,
          extras: extras as never,
          design: design as never,
          layout: layout as never,
        }).eq("id", id);
      }

      stateRef.current = init;
      history.current = { stack: [init], index: 0 };
      setState(init);
    })();
  }, [id, navigate, paramTemplate, paramCity]);

  const persist = useCallback(async (s: State) => {
    setStatus("saving");
    const { doc } = s;
    const extras = {
      projects: doc.projects, languages: doc.languages, certifications: doc.certifications,
      awards: doc.awards, references: doc.references, interests: doc.interests, socials: doc.socials,
    };
    const { error } = await supabase.from("resumes").update({
      title: s.title, template: s.template,
      full_name: doc.full_name, headline: doc.headline, photo_url: doc.photo_url,
      email: doc.email, phone: doc.phone, location: doc.location, website: doc.website,
      summary: doc.summary, experience: doc.experience, education: doc.education, skills: doc.skills,
      extras: extras as never, design: s.design as never, layout: s.layout as never,
    }).eq("id", id);
    setStatus(error ? "idle" : "saved");
    if (error) toast.error(t("editor.saveError"));
  }, [id]);

  // Apply an update: live state + debounced history checkpoint + debounced autosave
  const apply = useCallback((next: State) => {
    stateRef.current = next;
    setState(next);
    clearTimeout(histTimer.current);
    histTimer.current = setTimeout(() => {
      const h = history.current;
      h.stack = h.stack.slice(0, h.index + 1);
      h.stack.push(stateRef.current!);
      h.index = h.stack.length - 1;
      force((n) => n + 1);
    }, 600);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(stateRef.current!), 1000);
  }, [persist]);

  const undo = useCallback(() => {
    clearTimeout(histTimer.current);
    const h = history.current;
    if (h.index <= 0) return;
    h.index -= 1;
    const s = h.stack[h.index];
    stateRef.current = s;
    setState(s);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(s), 800);
    force((n) => n + 1);
  }, [persist]);

  const redo = useCallback(() => {
    const h = history.current;
    if (h.index >= h.stack.length - 1) return;
    h.index += 1;
    const s = h.stack[h.index];
    stateRef.current = s;
    setState(s);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(s), 800);
    force((n) => n + 1);
  }, [persist]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-secondary/30">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const { doc, design, layout, template } = state;
  // Legacy rows stored the literal "Mi CV"; show the translated default for those too.
  const displayTitle =
    state.title === DEFAULT_RESUME_TITLE || state.title === "Mi CV"
      ? t("editor.defaultTitle")
      : state.title;
  const setDoc = (patch: Partial<ResumeDoc>) => apply({ ...state, doc: { ...doc, ...patch } });
  const setDesign = (patch: Partial<Design>) => apply({ ...state, design: { ...design, ...patch } });
  const setLayout = (l: Layout) => apply({ ...state, layout: l });
  const canUndo = history.current.index > 0;
  const canRedo = history.current.index < history.current.stack.length - 1;

  return (
    <div className="min-h-screen bg-secondary/30">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
          <Link to="/panel/curriculums" className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t("editor.back")}</span>
          </Link>
          <Input
            value={displayTitle}
            onChange={(e) => apply({ ...state, title: e.target.value })}
            className="max-w-[220px] border-transparent bg-transparent font-medium focus-visible:border-input"
          />
          <div className="flex items-center gap-1.5">
            <span className="mr-1 hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
              {status === "saving" ? <><Loader2 className="h-3 w-3 animate-spin" /> {t("editor.saving")}</> : status === "saved" ? <><Check className="h-3 w-3" /> {t("editor.saved")}</> : null}
            </span>
            <Button variant="ghost" size="icon" disabled={!canUndo} onClick={undo} title={t("editor.undo")}><Undo2 className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" disabled={!canRedo} onClick={redo} title={t("editor.redo")}><Redo2 className="h-4 w-4" /></Button>
            <Button className="gap-2" onClick={async () => {
              setExporting(true);
              const toastId = toast.loading(t("editor.pdfGenerating"));
              try {
                const pdfBlob = await exportToPdf("resume-print-area", displayTitle);

                const { data: userData } = await supabase.auth.getUser();
                const userId = userData.user?.id || "anonymous";
                const fileName = `${displayTitle.replace(/[^a-zA-Z0-9.-]/g, "_")}.pdf`;

                // Track the generation for the admin report (/admin/pdfs).
                // Fire-and-forget: logging never blocks the download.
                if (userData.user?.id) {
                  void logPdfGeneration(supabase, {
                    userId: userData.user.id,
                    userEmail: userData.user.email ?? null,
                    cvId: id,
                    cvTitle: state.title,
                    templateId: state.template,
                    templateName: getTemplate(state.template)?.name ?? state.template,
                  });
                }

                try {
                  const { uploadUrl, storagePath, fileId } = await getUploadUrlFn({
                    data: {
                      fileName,
                      fileType: "application/pdf",
                      fileSize: pdfBlob.size,
                      isPublic: false,
                      folder: `users/${userId}/pdf`,
                    }
                  });
                  const r = await fetch(uploadUrl, { method: "PUT", body: pdfBlob, headers: { "Content-Type": "application/pdf" } });
                  if (r.ok) {
                    await confirmUploadFn({ data: { fileId, fileSize: pdfBlob.size } });
                    await supabase.from("downloads").insert({
                      user_id: userId, title: fileName, kind: "pdf",
                      storage_path: storagePath, size_bytes: pdfBlob.size, source: "cv_generated",
                    });
                  }
                } catch { /* Storage optional — still download */ }

                const link = document.createElement("a");
                link.href = URL.createObjectURL(pdfBlob);
                link.download = fileName;
                link.click();

                toast.success(t("editor.pdfDownloaded"), { id: toastId });
              } catch (err: any) {
                console.error("Export error:", err);
                toast.error(t("editor.pdfError"), { id: toastId });
              } finally {
                setExporting(false);
              }
            }} disabled={exporting || exportingDocx}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              <span className="hidden sm:inline">{t("editor.downloadPdf")}</span>
            </Button>

            <Button variant="outline" className="gap-2" onClick={async () => {
              setExportingDocx(true);
              const toastId = toast.loading(t("editor.docxGenerating"));
              try {
                await exportToDocx(doc, design, displayTitle);
                toast.success(t("editor.docxDownloaded"), { id: toastId });
              } catch (err: any) {
                console.error("DOCX error:", err);
                toast.error(t("editor.docxError"), { id: toastId });
              } finally {
                setExportingDocx(false);
              }
            }} disabled={exporting || exportingDocx}>
              {exportingDocx ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              <span className="hidden sm:inline">{t("editor.downloadDocx")}</span>
            </Button>
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl gap-1 px-4">
          {([["content", t("editor.tabContent"), FileText], ["sections", t("editor.tabSections"), ListOrdered], ["design", t("editor.tabDesign"), Palette], ["template", t("editor.tabTemplate"), LayoutTemplate]] as const).map(([t, lbl, Icon]) => (
            <button key={t} onClick={() => setTab(t)} className={cn("flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors", tab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              <Icon className="h-4 w-4" /> {lbl}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5 print:hidden">
          {tab === "content" && <ContentTab doc={doc} setDoc={setDoc} templateId={template} />}
          {tab === "sections" && <SectionsTab layout={layout} setLayout={setLayout} />}
          {tab === "design" && <DesignTab design={design} setDesign={setDesign} />}
          {tab === "template" && <TemplateTab current={template} onPick={(tid) => apply({ ...state, template: tid })} />}
        </div>
        <div className="lg:sticky lg:top-32 lg:self-start">
          <ResumePreview templateId={template} doc={doc} design={design} layout={layout} />
        </div>
      </main>

      {/* Print-only, full-scale render */}
      <div id="resume-print-area">
        <ResumePaper templateId={template} doc={doc} design={design} layout={layout} />
      </div>
    </div>
  );
}

/* ---------- Content tab ---------- */
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-4 font-display text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function ContentTab({ doc, setDoc, templateId }: { doc: ResumeDoc; setDoc: (p: Partial<ResumeDoc>) => void; templateId: string }) {
  const { prefs, t } = useSettings();
  const lang = prefs.resumeLang === "bilingual" ? "bilingual" : prefs.resumeLang;
  const docRef = useRef(doc);
  docRef.current = doc;
  const getContext = useCallback((): ResumeAiContext => {
    const d = docRef.current;
    const cslug = (d as any)?.citySlug || "";
    let cityName = "";
    if (cslug && cslug !== "none") {
      const c = getStaticCityBySlug(cslug);
      if (c) cityName = c.name;
    } else if (d.location) {
      const loc = d.location.toLowerCase();
      const match = getStaticCities().find((c) => loc.includes(c.name.toLowerCase()));
      if (match) cityName = match.name;
    }

    return {
      templateId,
      jobTitle: d.headline || d.experience[0]?.role || "",
      headline: d.headline,
      industry: "",
      targetCountry: "México",
      city: cityName,
      skills: d.skills,
      experience: d.experience.map((e) => ({ role: e.role, company: e.company, description: e.description })),
      education: d.education.map((e) => ({ degree: e.degree, school: e.school })),
    };
  }, [templateId]);
  return (
    <AiProvider lang={lang} getContext={getContext}>
      <Card title={t("editor.personalTitle")}>
        <div className="space-y-3">
          <PhotoField value={doc.photo_url} onChange={(v) => setDoc({ photo_url: v })} />
          <TextField label={t("editor.fullName")} value={doc.full_name} onChange={(v) => setDoc({ full_name: v })} />
          <AiField label={t("editor.headline")} section="Título profesional" field="Título / headline" value={doc.headline} onChange={(v) => setDoc({ headline: v })} placeholder={t("editor.headlinePh")} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label={t("editor.email")} value={doc.email} onChange={(v) => setDoc({ email: v })} />
            <TextField label={t("editor.phone")} value={doc.phone} onChange={(v) => setDoc({ phone: v })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">{t("editor.cityAi")}</Label>
              <Select
                value={(doc as any).citySlug || "none"}
                onValueChange={(val) => {
                  const selected = getStaticCityBySlug(val);
                  if (selected) {
                    setDoc({
                      location: `${selected.name}, ${selected.stateCode}`,
                      citySlug: val
                    } as any);
                  } else {
                    setDoc({
                      citySlug: "none"
                    } as any);
                  }
                }}
              >
                <SelectTrigger className="h-9 w-full bg-background border border-input rounded-md px-3 py-1 text-sm shadow-sm">
                  <SelectValue placeholder={t("editor.none")} />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectItem value="none">{t("editor.none")}</SelectItem>
                  {getStaticCities().map((c) => (
                    <SelectItem key={c.slug} value={c.slug}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <TextField label={t("editor.location")} value={doc.location} onChange={(v) => setDoc({ location: v })} placeholder={t("editor.locationPh")} />
          </div>
          <div className="space-y-1.5">
            <TextField label={t("editor.website")} value={doc.website} onChange={(v) => setDoc({ website: v })} />
          </div>
        </div>
      </Card>
      <Card title={SECTION_LABELS.summary}>
        <AiField label="" section="Resumen profesional" field="Resumen profesional" multiline rows={4} value={doc.summary} onChange={(v) => setDoc({ summary: v })} placeholder={t("editor.summaryPh")} />
      </Card>
      <Card title={SECTION_LABELS.experience}>
        <ArrayEditor
          items={doc.experience}
          onChange={(v) => setDoc({ experience: v })}
          blank={{ role: "", company: "", period: "", location: "", description: "" }}
          addLabel={t("editor.addExperience")}
          render={(e, up) => (
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder={t("editor.rolePh")} value={e.role} onChange={(ev) => up({ role: ev.target.value })} />
                <Input placeholder={t("editor.companyPh")} value={e.company} onChange={(ev) => up({ company: ev.target.value })} />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder={t("editor.periodPh")} value={e.period} onChange={(ev) => up({ period: ev.target.value })} />
                <Input placeholder={t("editor.locationPlaceholder")} value={e.location} onChange={(ev) => up({ location: ev.target.value })} />
              </div>
              <AiField label="" section="Experiencia laboral" field="Logros y responsabilidades" multiline rows={3} value={e.description} onChange={(v) => up({ description: v })} placeholder={t("editor.achievementsPh")} />
            </div>
          )}
        />
      </Card>
      <Card title={SECTION_LABELS.education}>
        <ArrayEditor
          items={doc.education}
          onChange={(v) => setDoc({ education: v })}
          blank={{ degree: "", school: "", period: "", location: "", description: "" }}
          addLabel={t("editor.addEducation")}
          render={(e, up) => (
            <div className="space-y-2">
              <Input placeholder={t("editor.degreePh")} value={e.degree} onChange={(ev) => up({ degree: ev.target.value })} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder={t("editor.institutionPh")} value={e.school} onChange={(ev) => up({ school: ev.target.value })} />
                <Input placeholder={t("editor.periodPh")} value={e.period} onChange={(ev) => up({ period: ev.target.value })} />
              </div>
              <AiField label="" section="Educación" field="Descripción" multiline rows={2} value={e.description} onChange={(v) => up({ description: v })} placeholder={t("editor.descOptionalPh")} />
            </div>
          )}
        />
      </Card>
      <Card title={SECTION_LABELS.skills}>
        <TagEditor items={doc.skills} onChange={(v) => setDoc({ skills: v })} placeholder={t("editor.addSkillPh")} />
        <div className="mt-3 flex gap-2">
          <AiSuggestButton section="Habilidades" current={doc.skills} onAdd={(items) => setDoc({ skills: [...doc.skills, ...items] })} action="suggest_skills" label={t("editor.suggestSkills")} />
          <AiSuggestButton section="Habilidades" current={doc.skills} onAdd={(items) => setDoc({ skills: [...doc.skills, ...items] })} action="suggest_keywords" label={t("editor.suggestKeywords")} />
        </div>
      </Card>
      <Card title={SECTION_LABELS.projects}>
        <ArrayEditor
          items={doc.projects}
          onChange={(v) => setDoc({ projects: v })}
          blank={{ name: "", description: "", link: "", period: "" }}
          addLabel={t("editor.addProject")}
          render={(p, up) => (
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder={t("editor.namePh")} value={p.name} onChange={(ev) => up({ name: ev.target.value })} />
                <Input placeholder={t("editor.periodPh")} value={p.period} onChange={(ev) => up({ period: ev.target.value })} />
              </div>
              <AiField label="" section="Proyectos" field="Descripción del proyecto" multiline rows={2} value={p.description} onChange={(v) => up({ description: v })} placeholder={t("editor.projectDescPh")} />
              <Input placeholder={t("editor.linkPh")} value={p.link} onChange={(ev) => up({ link: ev.target.value })} />
            </div>
          )}
        />
      </Card>
      <Card title={SECTION_LABELS.languages}>
        <ArrayEditor
          items={doc.languages}
          onChange={(v) => setDoc({ languages: v })}
          blank={{ name: "", level: "" }}
          addLabel={t("editor.addLanguage")}
          render={(l, up) => (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder={t("editor.languagePh")} value={l.name} onChange={(ev) => up({ name: ev.target.value })} />
              <Input placeholder={t("editor.levelPh")} value={l.level} onChange={(ev) => up({ level: ev.target.value })} />
            </div>
          )}
        />
      </Card>
      <Card title={SECTION_LABELS.certifications}>
        <ArrayEditor
          items={doc.certifications}
          onChange={(v) => setDoc({ certifications: v })}
          blank={{ name: "", issuer: "", year: "" }}
          addLabel={t("editor.addCertification")}
          render={(c, up) => (
            <div className="space-y-2">
              <Input placeholder={t("editor.namePh")} value={c.name} onChange={(ev) => up({ name: ev.target.value })} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder={t("editor.issuerPh")} value={c.issuer} onChange={(ev) => up({ issuer: ev.target.value })} />
                <Input placeholder={t("editor.yearPh")} value={c.year} onChange={(ev) => up({ year: ev.target.value })} />
              </div>
            </div>
          )}
        />
      </Card>
      <Card title={SECTION_LABELS.awards}>
        <ArrayEditor
          items={doc.awards}
          onChange={(v) => setDoc({ awards: v })}
          blank={{ name: "", issuer: "", year: "" }}
          addLabel={t("editor.addAward")}
          render={(a, up) => (
            <div className="space-y-2">
              <Input placeholder={t("editor.namePh")} value={a.name} onChange={(ev) => up({ name: ev.target.value })} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder={t("editor.awardedByPh")} value={a.issuer} onChange={(ev) => up({ issuer: ev.target.value })} />
                <Input placeholder={t("editor.yearPh")} value={a.year} onChange={(ev) => up({ year: ev.target.value })} />
              </div>
            </div>
          )}
        />
      </Card>
      <Card title={SECTION_LABELS.references}>
        <ArrayEditor
          items={doc.references}
          onChange={(v) => setDoc({ references: v })}
          blank={{ name: "", relation: "", contact: "" }}
          addLabel={t("editor.addReference")}
          render={(r, up) => (
            <div className="space-y-2">
              <Input placeholder={t("editor.namePh")} value={r.name} onChange={(ev) => up({ name: ev.target.value })} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder={t("editor.relationPh")} value={r.relation} onChange={(ev) => up({ relation: ev.target.value })} />
                <Input placeholder={t("editor.contactPh")} value={r.contact} onChange={(ev) => up({ contact: ev.target.value })} />
              </div>
            </div>
          )}
        />
      </Card>
      <Card title={SECTION_LABELS.interests}>
        <TagEditor items={doc.interests} onChange={(v) => setDoc({ interests: v })} placeholder={t("editor.addInterestPh")} />
      </Card>
      <Card title={SECTION_LABELS.socials}>
        <ArrayEditor
          items={doc.socials}
          onChange={(v) => setDoc({ socials: v })}
          blank={{ label: "", url: "" }}
          addLabel={t("editor.addSocial")}
          render={(s, up) => (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder={t("editor.socialLabelPh")} value={s.label} onChange={(ev) => up({ label: ev.target.value })} />
              <Input placeholder={t("editor.urlPh")} value={s.url} onChange={(ev) => up({ url: ev.target.value })} />
            </div>
          )}
        />
      </Card>
    </AiProvider>
  );
}

function PhotoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useSettings();
  const inputRef = useRef<HTMLInputElement>(null);
  async function onFile(file: File) {
    const dataUrl = await resizeImage(file, 400);
    onChange(dataUrl);
  }
  return (
    <div className="flex items-center gap-3">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-border bg-secondary">
        {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-muted-foreground"><Upload className="h-5 w-5" /></div>}
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>{t("editor.uploadPhoto")}</Button>
        {value && <Button variant="ghost" size="sm" onClick={() => onChange("")}><X className="h-4 w-4" /></Button>}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </div>
    </div>
  );
}

function resizeImage(file: File, max: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ---------- Sections tab (show/hide + drag reorder) ---------- */
function SectionsTab({ layout, setLayout }: { layout: Layout; setLayout: (l: Layout) => void }) {
  const { t } = useSettings();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const order = layout.order.length ? layout.order : ALL_SECTIONS;

  function toggle(key: SectionKey) {
    const hidden = layout.hidden.includes(key) ? layout.hidden.filter((k) => k !== key) : [...layout.hidden, key];
    setLayout({ ...layout, hidden });
  }
  function move(from: number, to: number) {
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setLayout({ ...layout, order: next });
  }

  return (
    <Card title={t("editor.sectionsTitle")}>
      <p className="mb-3 text-xs text-muted-foreground">{t("editor.sectionsHint")}</p>
      <div className="space-y-2">
        {order.map((key, i) => {
          const hidden = layout.hidden.includes(key);
          return (
            <div
              key={key}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (dragIndex !== null && dragIndex !== i) move(dragIndex, i); setDragIndex(null); }}
              className={cn("flex items-center gap-2 rounded-lg border border-border bg-card p-2.5", dragIndex === i && "opacity-50")}
            >
              <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" />
              <span className={cn("flex-1 text-sm", hidden && "text-muted-foreground line-through")}>{SECTION_LABELS[key]}</span>
              <button onClick={() => toggle(key)} className="text-muted-foreground hover:text-foreground">
                {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- Design tab ---------- */
function DesignTab({ design, setDesign }: { design: Design; setDesign: (p: Partial<Design>) => void }) {
  const { t } = useSettings();
  const swatches = ["#2563eb", "#0ea5e9", "#0d9488", "#16a34a", "#7c3aed", "#e11d48", "#ea580c", "#c8a44d", "#111827"];
  return (
    <>
      <Card title={t("editor.accentTitle")}>
        <div className="flex flex-wrap items-center gap-2">
          {swatches.map((c) => (
            <button key={c} onClick={() => setDesign({ accent: c })} className={cn("h-8 w-8 rounded-full border-2", design.accent.toLowerCase() === c ? "border-foreground" : "border-transparent")} style={{ background: c }} />
          ))}
          <input type="color" value={design.accent} onChange={(e) => setDesign({ accent: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent" />
        </div>
      </Card>
      <Card title={t("editor.typographyTitle")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">{t("editor.headingsLabel")}</Label>
            <select value={design.headingFont} onChange={(e) => setDesign({ headingFont: e.target.value as Design["headingFont"] })} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
              {Object.entries(FONT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{t("editor.bodyLabel")}</Label>
            <select value={design.bodyFont} onChange={(e) => setDesign({ bodyFont: e.target.value as Design["bodyFont"] })} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
              {Object.entries(FONT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        <Slider label={t("editor.fontSizeLabel", { pct: Math.round(design.fontScale * 100) })} min={0.85} max={1.2} step={0.05} value={design.fontScale} onChange={(v) => setDesign({ fontScale: v })} />
      </Card>
      <Card title={t("editor.spacingTitle")}>
        <Slider label={t("editor.marginsLabel", { mm: design.margin })} min={8} max={22} step={1} value={design.margin} onChange={(v) => setDesign({ margin: v })} />
        <Slider label={t("editor.sectionSpacingLabel", { pct: Math.round(design.spacing * 100) })} min={0.7} max={1.5} step={0.1} value={design.spacing} onChange={(v) => setDesign({ spacing: v })} />
      </Card>
      <Card title={t("editor.pageFormatTitle")}>
        <div className="flex gap-2">
          {(["a4", "letter"] as const).map((p) => (
            <Button key={p} variant={design.paper === p ? "default" : "outline"} size="sm" onClick={() => setDesign({ paper: p })}>
              {p === "a4" ? t("editor.a4") : t("editor.letter")}
            </Button>
          ))}
        </div>
      </Card>
    </>
  );
}

function Slider({ label, value, onChange, min, max, step }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number }) {
  return (
    <div className="mt-3 space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-primary" />
    </div>
  );
}

/* ---------- Template tab ---------- */
function TemplateTab({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  const { t } = useSettings();
  return (
    <Card title={t("editor.templateTitle")}>
      <p className="mb-4 text-xs text-muted-foreground">{t("editor.templateHint")}</p>
      <div className="grid grid-cols-2 gap-3">
        {TEMPLATES.map((t) => (
          <button key={t.id} onClick={() => onPick(t.id)} className={cn("group overflow-hidden rounded-xl border-2 text-left transition-colors", current === t.id ? "border-primary" : "border-border hover:border-primary/40")}>
            <div className="relative aspect-[3/4] overflow-hidden bg-secondary">
              <ResumeThumb templateId={t.id} accent={t.accent} />
              {current === t.id && <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-3 w-3" /></span>}
            </div>
            <div className="p-2">
              <div className="flex items-center gap-1 text-xs font-semibold">{t.name}</div>
              <div className="mt-0.5 flex flex-wrap gap-1">
                {t.ats && <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600">ATS</span>}
                {t.premium && <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600">Premium</span>}
              </div>
            </div>
          </button>
        ))}
      </div>
    </Card>
  );
}