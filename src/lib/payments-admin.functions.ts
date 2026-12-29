import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Read-only payment gateway status for the admin Subscriptions page.
//
// Why this exists: the gateway itself is configured ONLY through Vercel
// environment variables (DODO_*), so there was nothing in the admin panel
// showing which gateway is live or whether setup is complete. This
// function reports configured / not-configured booleans and the public
// product IDs — secret values (API key, webhook secret) never leave the
// server. Keys stay in Vercel env; nothing here can change them.

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (!isAdmin) throw new Error("Forbidden: admin only");
}

export type AdminPaymentsStatus = {
  // "dodo" = both plans sell through Dodo; "partial" = only one plan;
  // "lemon-fallback" = Dodo not configured, checkout uses Lemon Squeezy.
  activeGateway: "dodo" | "partial" | "lemon-fallback";
  environment: "live" | "test";
  apiKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  monthlyProductId: string | null;
  annualProductId: string | null;
  monthlyCheckoutReady: boolean;
  annualCheckoutReady: boolean;
  webhookUrl: string;
  totalUsers: number;
  proUsers: number;
  // null when the dodo_subscription_id column does not exist yet
  // (migration 20261227120000 not run).
  dodoSubscriptions: number | null;
  recentInvoices: Array<{
    id: string;
    number: string;
    concept: string;
    amount: number;
    currency: string;
    status: string;
    issued_at: string;
  }>;
};

export const getAdminPaymentsStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminPaymentsStatus> => {
    await assertAdmin(context);

    const { dodoApiBaseUrl, dodoProductId, isDodoCheckoutConfigured } =
      await import("./dodo.server");
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );

    const monthlyReady = isDodoCheckoutConfigured("monthly");
    const annualReady = isDodoCheckoutConfigured("annual");

    const [profiles, dodoSubs, invoices] = await Promise.all([
      supabaseAdmin.from("profiles").select("plan"),
      supabaseAdmin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .not("dodo_subscription_id", "is", null),
      supabaseAdmin
        .from("invoices")
        .select("id, number, concept, amount, currency, status, issued_at")
        .order("issued_at", { ascending: false })
        .limit(5),
    ]);

    const profileRows = profiles.data ?? [];

    return {
      activeGateway:
        monthlyReady && annualReady
          ? "dodo"
          : monthlyReady || annualReady
            ? "partial"
            : "lemon-fallback",
      environment: dodoApiBaseUrl().includes("test.") ? "test" : "live",
      apiKeyConfigured: Boolean(process.env.DODO_PAYMENTS_API_KEY),
      webhookSecretConfigured: Boolean(process.env.DODO_PAYMENTS_WEBHOOK_KEY),
      monthlyProductId: dodoProductId("monthly"),
      annualProductId: dodoProductId("annual"),
      monthlyCheckoutReady: monthlyReady,
      annualCheckoutReady: annualReady,
      webhookUrl: "https://www.cvai.com.mx/api/dodo-webhook",
      totalUsers: profileRows.length,
      proUsers: profileRows.filter(
        (p: any) => (p.plan ?? "").toLowerCase() === "pro",
      ).length,
      dodoSubscriptions: dodoSubs.error ? null : (dodoSubs.count ?? 0),
      recentInvoices: (invoices.data ?? []) as AdminPaymentsStatus["recentInvoices"],
    };
  });
