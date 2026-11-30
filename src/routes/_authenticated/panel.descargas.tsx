import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Download, Loader2, Upload, Link2, Trash2, Plus, FileText, FileType2,
  Sparkles, ExternalLink, Copy,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import { getSignedDownloadUrl, deleteFile } from "@/lib/storage.functions";
import { Uploader } from "@/components/storage/uploader";
import { useServerFn } from "@tanstack/react-start";

export const Route = createFileRoute("/_authenticated/panel/descargas")({
  component: DescargasPage,
});

type Kind = "pdf" | "docx" | "link" | "generado";
type Item = {
  id: string;
  title: string;
  kind: Kind;
  storage_path: string | null;
  url: string | null;
  source: string | null;
  size_bytes: number | null;
  created_at: string;
};

const TABS: { key: Kind | "todos"; labelKey: string; icon: typeof FileText }[] = [
  { key: "todos", labelKey: "panel.descargas.tabAll", icon: Download },
  { key: "pdf", labelKey: "panel.descargas.tabPdf", icon: FileText },
  { key: "docx", labelKey: "panel.descargas.tabDocx", icon: FileType2 },
  { key: "link", labelKey: "panel.descargas.tabLink", icon: Link2 },
  { key: "generado", labelKey: "panel.descargas.tabGenerated", icon: Sparkles },
];

const kindMeta: Record<Kind, { labelKey: string; icon: typeof FileText; color: string }> = {
  pdf: { labelKey: "panel.descargas.kindPdf", icon: FileText, color: "text-red-500 bg-red-500/10" },
  docx: { labelKey: "panel.descargas.kindDocx", icon: FileType2, color: "text-blue-500 bg-blue-500/10" },
  link: { labelKey: "panel.descargas.kindLink", icon: Link2, color: "text-emerald-500 bg-emerald-500/10" },
  generado: { labelKey: "panel.descargas.kindGenerated", icon: Sparkles, color: "text-primary bg-primary/10" },
};

// FIX-19: downloads.source is stored as a language-neutral code
// ("manual_upload" / "shared_link" / "cv_generated"); legacy rows written
// with the old Spanish strings are mapped to the same keys at render time.
const SOURCE_KEYS: Record<string, string> = {
  manual_upload: "panel.descargas.source.manualUpload",
  shared_link: "panel.descargas.source.sharedLink",
  cv_generated: "panel.descargas.source.cvGenerated",
  "Subida manual": "panel.descargas.source.manualUpload",
  "Enlace compartido": "panel.descargas.source.sharedLink",
  "CV Generado": "panel.descargas.source.cvGenerated",
};

function fmtSize(n: number | null) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function DescargasPage() {
  const { t, formatDate } = useSettings();
  const sourceLabel = (s: string | null) => {
    if (!s) return "";
    const key = SOURCE_KEYS[s];
    return key ? t(key) : s;
  };
  const getSignedDownloadUrlFn = useServerFn(getSignedDownloadUrl);
  const deleteFileFn = useServerFn(deleteFile);

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Kind | "todos">("todos");
  const [uid, setUid] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  async function load() {
    const { data: userRes } = await supabase.auth.getUser();
    setUid(userRes.user?.id ?? null);
    const { data } = await supabase
      .from("downloads")
      .select("id, title, kind, storage_path, url, source, size_bytes, created_at")
      .order("created_at", { ascending: false });
    setItems((data as Item[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function open(item: Item) {
    if (item.kind === "link" && item.url) return window.open(item.url, "_blank");
    if (item.storage_path) {
      const res = await getSignedDownloadUrlFn({ data: { storagePath: item.storage_path, expiresInSeconds: 3600 } });
      if (res?.signedUrl) window.open(res.signedUrl, "_blank");
      else toast.error(t("panel.descargas.openError"));
    }
  }

  async function copyLink(item: Item) {
    if (item.kind === "link" && item.url) {
      await navigator.clipboard.writeText(item.url);
      return toast.success(t("panel.descargas.linkCopied"));
    }
    if (item.storage_path) {
      const res = await getSignedDownloadUrlFn({ data: { storagePath: item.storage_path, expiresInSeconds: 60 * 60 * 24 * 7 } });
      if (res?.signedUrl) { await navigator.clipboard.writeText(res.signedUrl); toast.success(t("panel.descargas.linkCopied7d")); }
    }
  }

  async function remove(item: Item) {
    if (item.storage_path) {
      try {
        await deleteFileFn({ data: { storagePath: item.storage_path } });
      } catch (err) {
        console.error("R2 delete error:", err);
      }
    }
    const { error } = await supabase.from("downloads").delete().eq("id", item.id);
    if (error) return toast.error(t("panel.descargas.deleteError"));
    setItems((l) => l.filter((x) => x.id !== item.id));
  }

  const filtered = tab === "todos" ? items : items.filter((i) => i.kind === tab);
  const count = (k: Kind) => items.filter((i) => i.kind === k).length;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Download className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold">{t("panel.descargas.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("panel.descargas.subtitle")}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button variant="outline"><Upload className="h-4 w-4" /> {t("panel.descargas.uploadFile")}</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader><DialogTitle>{t("panel.descargas.uploadTitle")}</DialogTitle></DialogHeader>
              <div className="py-4">
                <Uploader
                  folder={`users/${uid || "anonymous"}`}
                  isPublic={false}
                  multiple={true}
                  maxSizeMb={10}
                  onUploadComplete={async (file) => {
                    const ext = (file.name.split(".").pop() ?? "").toLowerCase();
                    const kind: Kind = ext === "pdf" ? "pdf" : ext === "docx" || ext === "doc" ? "docx" : "generado";
                    
                    const { data, error } = await supabase.from("downloads").insert({
                      user_id: uid!,
                      title: file.name,
                      kind,
                      storage_path: file.path,
                      size_bytes: file.size,
                      source: "manual_upload",
                    }).select("id, title, kind, storage_path, url, source, size_bytes, created_at").single();
                    
                    if (!error && data) {
                      setItems((l) => [data as Item, ...l]);
                    }
                  }}
                />
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4" /> {t("panel.descargas.addLink")}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{t("panel.descargas.addLinkTitle")}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("panel.descargas.nameLabel")}</Label>
                  <Input value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} placeholder={t("panel.descargas.namePh")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("panel.descargas.urlLabel")}</Label>
                  <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={async () => {
                  if (!uid || !linkUrl.trim()) return;
                  const { data, error } = await supabase.from("downloads").insert({
                    user_id: uid, title: linkTitle.trim() || linkUrl.trim(), kind: "link", url: linkUrl.trim(), source: "shared_link",
                  }).select("id, title, kind, storage_path, url, source, size_bytes, created_at").single();
                  if (error || !data) return toast.error(t("panel.descargas.linkSaveError"));
                  setItems((l) => [data as Item, ...l]);
                  setLinkOpen(false); setLinkTitle(""); setLinkUrl("");
                  toast.success(t("panel.descargas.linkAdded"));
                }}><Link2 className="h-4 w-4" /> {t("panel.descargas.saveLink")}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["pdf", "docx", "link", "generado"] as Kind[]).map((k) => {
          const M = kindMeta[k];
          return (
            <button key={k} onClick={() => setTab(k)}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-left transition hover:border-primary/40">
              <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${M.color}`}>
                <M.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-bold">{count(k)}</p>
                <p className="text-xs text-muted-foreground">{t(TABS.find((tb) => tb.key === k)?.labelKey ?? "")}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tb) => (
          <button key={tb.key} onClick={() => setTab(tb.key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
              tab === tb.key ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
            }`}>
            <tb.icon className="h-3.5 w-3.5" /> {t(tb.labelKey)}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><Download className="h-6 w-6" /></span>
          <h2 className="mt-4 font-display text-lg font-semibold">{t("panel.descargas.emptyTitle")}</h2>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">{t("panel.descargas.emptyDesc")}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => {
            const M = kindMeta[item.kind];
            return (
              <div key={item.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${M.color}`}>
                  <M.icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {t(M.labelKey)}
                    {item.size_bytes ? ` · ${fmtSize(item.size_bytes)}` : ""}
                    {item.source ? ` · ${sourceLabel(item.source)}` : ""}
                    {` · ${formatDate(item.created_at)}`}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" onClick={() => copyLink(item)} title={t("panel.descargas.copyLink")}><Copy className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => open(item)} title={t("panel.descargas.open")}><ExternalLink className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(item)} title={t("panel.descargas.delete")}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
