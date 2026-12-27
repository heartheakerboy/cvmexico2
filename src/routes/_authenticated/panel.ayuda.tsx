import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  LifeBuoy, HelpCircle, PlayCircle, Mail, MessageCircle,
  MessageSquare, Lightbulb, Loader2, Send,
} from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/panel/ayuda")({
  component: AyudaPage,
});

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-border bg-card p-5">{children}</div>;
}

// YouTube tutorials (@CVAImx), in the same order as panel.ayuda.video.1-4.
// Clicking a card plays the video in an in-page popup (no redirect to YouTube).
const VIDEO_IDS = [
  "4dLD0E8sKtM", // Crea tu CV en 5 minutos
  "tj-xbPFRCZc", // Optimiza tu CV para ATS
  "Gem00TtbnaI", // Escribe con IA
  "_qDhXYbwRI8", // Prepárate para la entrevista
];

function AyudaPage() {
  const { t } = useSettings();
  // FIX-19: FAQ/video copy lives in the locale files now (panel.ayuda.faq.*,
  // panel.ayuda.video.*) instead of duplicated ES/EN arrays.
  const faqs = [1, 2, 3, 4, 5].map((n) => ({
    q: t(`panel.ayuda.faq.${n}.q`),
    a: t(`panel.ayuda.faq.${n}.a`),
  }));
  const videos = [1, 2, 3, 4].map((n) => ({
    t: t(`panel.ayuda.video.${n}.t`),
    d: t(`panel.ayuda.video.${n}.d`),
    id: VIDEO_IDS[n - 1],
  }));
  const [activeVideo, setActiveVideo] = useState<number | null>(null);

  const [form, setForm] = useState({ subject: "", message: "", priority: "medium" });
  const [feedback, setFeedback] = useState("");
  const [feature, setFeature] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(kind: "support" | "feedback" | "feature") {
    const value = kind === "support" ? form.message : kind === "feedback" ? feedback : feature;
    if (!value.trim()) {
      toast.error(t("panel.ayuda.emptyMessage"));
      return;
    }
    setSending(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const user = userRes.user;

      let name = t("panel.ayuda.anonymous");
      let email = "";
      if (user) {
        email = user.email || "";
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle();
        if (profile?.full_name) name = profile.full_name;
      }

      const subjectText = kind === "support"
        ? (form.subject.trim() || t("panel.ayuda.supportDefaultSubject"))
        : kind === "feedback"
          ? t("panel.ayuda.feedbackSubject")
          : t("panel.ayuda.featureSubject");

      const { error } = await supabase.from("support_tickets").insert({
        subject: subjectText,
        message: value.trim(),
        type: kind === "support" ? "ticket" : kind,
        status: "open",
        priority: kind === "support" ? form.priority : "medium",
        requester_name: name,
        requester_email: email,
        user_id: user?.id || null,
      });

      if (error) throw error;

      if (kind === "support") setForm({ subject: "", message: "", priority: "medium" });
      if (kind === "feedback") setFeedback("");
      if (kind === "feature") setFeature("");
      toast.success(t("panel.ayuda.sent"));
    } catch (err: any) {
      console.error("Submit ticket error:", err);
      toast.error(t("panel.ayuda.sendError"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-16">
      <header className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <LifeBuoy className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-semibold">{t("panel.ayuda.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("panel.ayuda.subtitle")}</p>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <a href="#faq" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent">
          <HelpCircle className="h-5 w-5 text-primary" />
          <span className="text-sm font-medium">{t("panel.ayuda.faqCard")}</span>
        </a>
        <a href="#videos" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent">
          <PlayCircle className="h-5 w-5 text-primary" />
          <span className="text-sm font-medium">{t("panel.ayuda.videosCard")}</span>
        </a>
        <a href="#contacto" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent">
          <Mail className="h-5 w-5 text-primary" />
          <span className="text-sm font-medium">{t("panel.ayuda.contactCard")}</span>
        </a>
      </div>

      <div id="faq" className="scroll-mt-6">
        <Card>
          <div className="mb-2 flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold">{t("panel.ayuda.faqTitle")}</h2>
          </div>
          <Accordion type="single" collapsible className="w-full">
            {faqs.map((f, i) => (
              <AccordionItem key={i} value={`faq-${i}`}>
                <AccordionTrigger className="text-left text-sm">{f.q}</AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Card>
      </div>

      <div id="videos" className="scroll-mt-6">
        <Card>
          <div className="mb-4 flex items-center gap-2">
            <PlayCircle className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold">{t("panel.ayuda.videosTitle")}</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {videos.map((v, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setActiveVideo(i)}
                aria-label={v.t}
                className="group block w-full cursor-pointer overflow-hidden rounded-xl border border-border text-left"
              >
                <div className="flex aspect-video items-center justify-center bg-primary/5">
                  <PlayCircle className="h-10 w-10 text-primary/70 transition-transform group-hover:scale-110" />
                </div>
                <div className="p-3">
                  <p className="text-sm font-medium">{v.t}</p>
                  <p className="text-xs text-muted-foreground">{v.d}</p>
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div id="contacto" className="scroll-mt-6">
        <Card>
          <Tabs defaultValue="support">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="support" className="gap-1.5"><Mail className="h-3.5 w-3.5" />{t("panel.ayuda.tabSupport")}</TabsTrigger>
              <TabsTrigger value="feedback" className="gap-1.5"><MessageSquare className="h-3.5 w-3.5" />{t("panel.ayuda.tabFeedback")}</TabsTrigger>
              <TabsTrigger value="feature" className="gap-1.5"><Lightbulb className="h-3.5 w-3.5" />{t("panel.ayuda.tabFeature")}</TabsTrigger>
            </TabsList>

            <TabsContent value="support" className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("panel.ayuda.subjectLabel")}</Label>
                  <Input value={form.subject} onChange={(e) => setForm((s) => ({ ...s, subject: e.target.value }))} placeholder={t("panel.ayuda.subjectPh")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("panel.ayuda.priorityLabel")}</Label>
                  <Select value={form.priority} onValueChange={(v) => setForm((s) => ({ ...s, priority: v }))}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">{t("panel.ayuda.priority.low")}</SelectItem>
                      <SelectItem value="medium">{t("panel.ayuda.priority.medium")}</SelectItem>
                      <SelectItem value="high">{t("panel.ayuda.priority.high")}</SelectItem>
                      <SelectItem value="urgent">{t("panel.ayuda.priority.urgent")}</SelectItem>
                      <SelectItem value="emergency">{t("panel.ayuda.priority.emergency")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("panel.ayuda.messageLabel")}</Label>
                <Textarea rows={4} value={form.message} onChange={(e) => setForm((s) => ({ ...s, message: e.target.value }))} placeholder={t("panel.ayuda.messagePh")} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => submit("support")} disabled={sending}>
                  {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                  {t("panel.ayuda.send")}
                </Button>
                <Button variant="outline" onClick={() => toast(t("panel.ayuda.liveChatSoon"))}>
                  <MessageCircle className="mr-2 h-4 w-4" />{t("panel.ayuda.liveChat")}
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="feedback" className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("panel.ayuda.feedbackLabel")}</Label>
                <Textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder={t("panel.ayuda.feedbackPh")} />
              </div>
              <Button onClick={() => submit("feedback")} disabled={sending}>
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                {t("panel.ayuda.sendFeedback")}
              </Button>
            </TabsContent>

            <TabsContent value="feature" className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("panel.ayuda.featureLabel")}</Label>
                <Textarea rows={4} value={feature} onChange={(e) => setFeature(e.target.value)} placeholder={t("panel.ayuda.featurePh")} />
              </div>
              <Button onClick={() => submit("feature")} disabled={sending}>
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lightbulb className="mr-2 h-4 w-4" />}
                {t("panel.ayuda.requestFeature")}
              </Button>
            </TabsContent>
          </Tabs>
        </Card>
      </div>

      <Dialog
        open={activeVideo !== null}
        onOpenChange={(open) => { if (!open) setActiveVideo(null); }}
      >
        <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0">
          {activeVideo !== null && (
            <>
              <div className="px-5 py-4 pr-12">
                <DialogTitle className="text-base">{videos[activeVideo].t}</DialogTitle>
                <DialogDescription className="sr-only">{videos[activeVideo].d}</DialogDescription>
              </div>
              <iframe
                key={videos[activeVideo].id}
                src={`https://www.youtube-nocookie.com/embed/${videos[activeVideo].id}?autoplay=1&rel=0`}
                title={videos[activeVideo].t}
                className="aspect-video w-full bg-black"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
