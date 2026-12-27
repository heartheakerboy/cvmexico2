import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  CreditCard, Loader2, Check, Save, Crown, ArrowUpRight, XCircle,
  Receipt, Ticket, FileText, Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSettings } from "@/lib/settings";
import { useServerFn } from "@tanstack/react-start";
import { createDodoCheckout, cancelDodoSubscription } from "@/lib/dodo.functions";
import { isImpersonating } from "@/lib/impersonation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/panel/cuenta")({
  component: CuentaPage,
});

type Plan = "free" | "pro";
type DbPlan = { id: string; name: string; price: number; interval: string; features: string[]; active: boolean; sort_order: number };
type Invoice = {
  id: string; number: string; concept: string; amount: number; currency: string;
  status: "pagado" | "pendiente" | "fallido" | "reembolsado"; method: string | null;
  period: string | null; issued_at: string;
};
type Billing = {
  legal_name: string; tax_id: string; company: string; email: string;
  address: string; city: string; country: string;
};

const emptyBilling: Billing = {
  legal_name: "", tax_id: "", company: "", email: "", address: "", city: "", country: "México",
};

const statusStyle: Record<Invoice["status"], string> = {
  pagado: "text-emerald-600 bg-emerald-500/10",
  pendiente: "text-amber-600 bg-amber-500/10",
  fallido: "text-red-600 bg-red-500/10",
  reembolsado: "text-muted-foreground bg-muted",
};
// Canonical displayed plan prices (code is the source of truth): the Supabase
// `plans` row was stale at $100, so plan cards show the canonical price
// instead of the DB price. Update the DB row to $99 to keep them in sync.
const canonicalPrice: Record<string, number> = { free: 0, pro: 99 };

function CuentaPage() {
  const { t, formatDate, formatNumber } = useSettings();
  // FIX-19: price number follows the user's locale prefs; the DB interval
  // ("mensual"/"anual") is translated, anything else is shown as stored.
  const mxnPrice = (price: number, interval: string) => {
    const iv = interval.toLowerCase();
    const label = iv.includes("anual") || iv.includes("annual") || iv.includes("year")
      ? t("panel.cuenta.intervalAnnual")
      : iv.includes("mensual") || iv.includes("month")
        ? t("panel.cuenta.intervalMensual")
        : interval;
    return `$${formatNumber(price)} MXN / ${label}`;
  };
  const [uid, setUid] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan>("free");
  const [dbPlans, setDbPlans] = useState<DbPlan[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [billing, setBilling] = useState<Billing>(emptyBilling);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [applying, setApplying] = useState(false);
  const [discount, setDiscount] = useState<{ code: string; percent: number } | null>(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">("annual");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const startDodoCheckout = useServerFn(createDodoCheckout);
  const cancelDodo = useServerFn(cancelDodoSubscription);
  const [cancelOpen, setCancelOpen] = useState(false);

  async function load() {
    const { data: userRes } = await supabase.auth.getUser();
    const id = userRes.user?.id ?? null;
    setUid(id);
    if (!id) return setLoading(false);
    const [{ data: profRow, error: profError }, { data: inv }, { data: bill }, { data: redeem }, { data: plans }] = await Promise.all([
      supabase.from("profiles").select("plan, pro_until").eq("id", id).maybeSingle(),
      supabase.from("invoices").select("*").order("issued_at", { ascending: false }),
      supabase.from("billing_details").select("*").eq("user_id", id).maybeSingle(),
      supabase.from("coupon_redemptions").select("coupons(code, percent_off)").order("created_at", { ascending: false }).limit(1),
      supabase.from("plans").select("*").eq("active", true).order("sort_order"),
    ]);
    // Fall back to plan-only if pro_until column does not exist yet
    // (migration not run), so Pro users never see Free by mistake.
    let prof: { plan: string; pro_until?: string | null } | null = profRow;
    if (!prof && profError) {
      const { data: fallback } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", id)
        .maybeSingle();
      prof = fallback;
    }
    if (prof) {
      const expired =
        prof.plan === "pro" &&
        prof.pro_until &&
        new Date(prof.pro_until).getTime() < Date.now();
      if (expired) {
        // Manual grant past its pro_until date: downgrade now instead of
        // waiting for the daily expire-manual-pro job.
        await supabase
          .from("profiles")
          .update({ plan: "free", pro_until: null })
          .eq("id", id);
        setPlan("free");
      } else {
        setPlan((prof.plan as Plan) ?? "free");
      }
    }
    setInvoices((inv as Invoice[]) ?? []);
    if (plans) setDbPlans(plans.map((p: any) => ({ ...p, features: Array.isArray(p.features) ? p.features : [] })) as DbPlan[]);
    if (bill) setBilling({
      legal_name: bill.legal_name ?? "", tax_id: bill.tax_id ?? "", company: bill.company ?? "",
      email: bill.email ?? userRes.user?.email ?? "", address: bill.address ?? "",
      city: bill.city ?? "", country: bill.country ?? "México",
    });
    else setBilling((b) => ({ ...b, email: userRes.user?.email ?? "" }));
    const r = (redeem as { coupons: { code: string; percent_off: number } | null }[] | null)?.[0]?.coupons;
    if (r) setDiscount({ code: r.code, percent: r.percent_off });
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const impersonating = isImpersonating();

  async function changePlan(next: Plan) {
    if (impersonating) return toast.error("Deshabilitado en modo soporte.");
    if (!uid || checkoutBusy) return;
    if (next === "pro") {
      setCheckoutBusy(true);
      toast.loading(t("panel.cuenta.redirecting"));
      try {
        // Dodo Payments checkout (monthly $99 MXN / annual $828 MXN).
        // Returns null while DODO_* env vars are unset -> Lemon fallback.
        const { checkoutUrl } = await startDodoCheckout({
          data: { plan: billingInterval },
        });
        if (checkoutUrl) {
          window.location.href = checkoutUrl;
          return;
        }
      } catch (e) {
        console.warn("[Checkout] Dodo no disponible, usando Lemon Squeezy:", e);
      }
      const baseCheckoutUrl = import.meta.env.VITE_LEMONSQUEEZY_CHECKOUT_URL || "https://curriculum-vitae-ai.lemonsqueezy.com/checkout/buy/1902372";
      const emailParam = billing.email ? `&checkout[email]=${encodeURIComponent(billing.email)}` : "";
      window.location.href = `${baseCheckoutUrl}?checkout[custom][user_id]=${uid}${emailParam}`;
      return;
    }

    // Cancel: a Dodo subscription is cancelled at period end (Pro stays
    // until then, per the refund policy; the webhook downgrades). Manual
    // grants / legacy Lemon fall through to the local downgrade.
    try {
      const { scheduled } = await cancelDodo();
      if (scheduled) {
        setCancelOpen(false);
        toast.success(t("panel.cuenta.cancelScheduled"));
        return;
      }
    } catch (e) {
      console.warn("[Cancel] No se pudo programar la cancelación en Dodo:", e);
      return toast.error(t("panel.cuenta.planUpdateError"));
    }

    const { error } = await supabase
      .from("profiles")
      .update({ plan: next, pro_until: null })
      .eq("id", uid);
    if (error) return toast.error(t("panel.cuenta.planUpdateError"));
    setPlan(next);
    setUpgradeOpen(false); setCancelOpen(false);
    toast.success(t("panel.cuenta.planCancelled"));
  }

  async function saveBilling() {
    if (!uid) return;
    setSaving(true);
    const { error } = await supabase.from("billing_details").upsert({
      user_id: uid, ...billing,
    }, { onConflict: "user_id" });
    setSaving(false);
    if (error) return toast.error(t("panel.cuenta.billingSaveError"));
    toast.success(t("panel.cuenta.billingSaved"));
  }

  async function applyCoupon() {
    if (!uid || !coupon.trim()) return;
    setApplying(true);
    const { data: c } = await supabase.from("coupons").select("id, code, percent_off")
      .eq("code", coupon.trim().toUpperCase()).eq("active", true).maybeSingle();
    if (!c) { setApplying(false); return toast.error(t("panel.cuenta.couponInvalid")); }
    const { error } = await supabase.from("coupon_redemptions").insert({ user_id: uid, coupon_id: c.id });
    setApplying(false);
    if (error && !error.message.includes("duplicate")) return toast.error(t("panel.cuenta.couponError"));
    setDiscount({ code: c.code, percent: c.percent_off });
    setCoupon("");
    toast.success(t("panel.cuenta.couponAppliedToast", { code: c.code, percent: c.percent_off }));
  }

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const bf = (k: keyof Billing, label: string) => (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Input value={billing[k]} onChange={(e) => setBilling((b) => ({ ...b, [k]: e.target.value }))} />
    </div>
  );

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CreditCard className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold">{t("panel.cuenta.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("panel.cuenta.subtitle")}</p>
        </div>
      </div>

      {/* Suscripción actual */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${plan === "pro" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
              {plan === "pro" ? <Crown className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
            </span>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("panel.cuenta.currentPlan")}</p>
              <p className="font-display text-xl font-bold">{plan === "pro" ? "Pro" : "Free"}</p>
              {discount && <p className="text-xs text-emerald-600">{t("panel.cuenta.couponApplied", { code: discount.code, percent: discount.percent })}</p>}
            </div>
          </div>
          <div className="flex gap-2">
            {plan === "free" ? (
              <Button disabled={impersonating} onClick={() => setUpgradeOpen(true)}><ArrowUpRight className="h-4 w-4" /> {t("panel.cuenta.upgradePlan")}</Button>
            ) : (
              <Button variant="outline" disabled={impersonating} onClick={() => setCancelOpen(true)}><XCircle className="h-4 w-4" /> {t("panel.cuenta.cancelPlan")}</Button>
            )}
          </div>
        </div>
      </div>

      {/* Planes */}
      <div className="grid gap-4 md:grid-cols-2">
        {dbPlans.length === 0 && (
          <p className="text-sm text-muted-foreground col-span-2">{t("panel.cuenta.loadingPlans")}</p>
        )}
        {dbPlans.map((p) => {
          const planKey = p.name.toLowerCase() as Plan;
          const active = planKey === plan;
          return (
            <div key={p.id} className={`rounded-2xl border p-5 ${active ? "border-primary bg-primary/5" : "border-border bg-card"}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">{p.name}</h3>
                {active && <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{t("panel.cuenta.active")}</span>}
              </div>
              <p className="mt-1 text-2xl font-bold">{mxnPrice(canonicalPrice[planKey] ?? p.price, p.interval)}</p>
              <ul className="mt-4 space-y-2">
                {p.features.map((f, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm text-foreground/80">
                    <Check className="h-4 w-4 text-primary" /> {f}
                  </li>
                ))}
              </ul>
              {!active && planKey === "pro" && (
                <Button className="mt-5 w-full" disabled={impersonating} onClick={() => setUpgradeOpen(true)}>{t("panel.cuenta.upgradeToPro")}</Button>
              )}
              {!active && planKey === "free" && (
                <Button variant="outline" className="mt-5 w-full" disabled={impersonating} onClick={() => setCancelOpen(true)}>{t("panel.cuenta.switchToFree")}</Button>
              )}
            </div>
          );
        })}
      </div>


      {/* Cupones */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold"><Ticket className="h-4 w-4" /> {t("panel.cuenta.couponsTitle")}</h2>
        <div className="mt-4 flex gap-2">
          <Input value={coupon} placeholder={t("panel.cuenta.couponPh")} onChange={(e) => setCoupon(e.target.value)} />
          <Button variant="outline" onClick={applyCoupon} disabled={applying}>
            {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : t("panel.cuenta.apply")}
          </Button>
        </div>
        {discount && <p className="mt-2 text-sm text-emerald-600">{t("panel.cuenta.couponActive", { code: discount.code, percent: discount.percent })}</p>}
      </div>

      {/* Facturación */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold"><FileText className="h-4 w-4" /> {t("panel.cuenta.billingTitle")}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {bf("legal_name", t("panel.cuenta.legalName"))}
          {bf("tax_id", t("panel.cuenta.taxId"))}
          {bf("company", t("panel.cuenta.company"))}
          {bf("email", t("panel.cuenta.billingEmail"))}
          {bf("address", t("panel.cuenta.address"))}
          {bf("city", t("panel.cuenta.city"))}
          {bf("country", t("panel.cuenta.country"))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={saveBilling} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("panel.cuenta.save")}
          </Button>
        </div>
      </div>

      {/* Facturas / Historial de pagos */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold"><Receipt className="h-4 w-4" /> {t("panel.cuenta.invoicesTitle")}</h2>
        {invoices.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t("panel.cuenta.noInvoices")}</p>
        ) : (
          <div className="mt-4 space-y-2">
            {invoices.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
                <div>
                  <p className="text-sm font-medium">{inv.concept} · {inv.number}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(inv.issued_at)}
                    {inv.method ? ` · ${inv.method}` : ""}{inv.period ? ` · ${inv.period}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold">${inv.amount.toFixed(2)} {inv.currency}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusStyle[inv.status]}`}>{t(`panel.cuenta.status.${inv.status}`)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upgrade dialog */}
      <Dialog open={upgradeOpen} onOpenChange={setUpgradeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("panel.cuenta.upgradeTitle")}</DialogTitle>
            <DialogDescription>
              {t("panel.cuenta.upgradeDesc")}
              {discount ? ` ${t("panel.cuenta.upgradeDescCoupon", { code: discount.code, percent: discount.percent })}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={billingInterval === "monthly" ? "default" : "outline"}
              onClick={() => setBillingInterval("monthly")}
            >
              {t("panel.cuenta.billingMonthly")}
            </Button>
            <Button
              variant={billingInterval === "annual" ? "default" : "outline"}
              onClick={() => setBillingInterval("annual")}
            >
              {t("panel.cuenta.billingAnnual")}
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUpgradeOpen(false)}>{t("panel.cuenta.cancel")}</Button>
            <Button onClick={() => changePlan("pro")} disabled={checkoutBusy || impersonating}>
              {checkoutBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />} {t("panel.cuenta.confirmPro")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("panel.cuenta.cancelTitle")}</DialogTitle>
            <DialogDescription>{t("panel.cuenta.cancelDesc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>{t("panel.cuenta.keepPro")}</Button>
            <Button variant="destructive" disabled={impersonating} onClick={() => changePlan("free")}>{t("panel.cuenta.confirmCancel")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


