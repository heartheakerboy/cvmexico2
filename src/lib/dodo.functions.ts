import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Dodo Payments checkout + cancellation for CVAI Pro.
// Prices live on the Dodo products themselves ($99 MXN/month,
// $828 MXN/year); this file only picks which product to sell.
//
// Fallback contract: while the DODO_* env vars are not set in Vercel,
// createDodoCheckout returns { checkoutUrl: null } and the UI falls back
// to the existing Lemon Squeezy checkout link, so deploying this code
// before the keys exist changes nothing for users. Once the env vars are
// set, Dodo takes over with no further deploy.

type DodoPlan = "monthly" | "annual";

const SITE_URL = "https://www.cvai.com.mx";

export const createDodoCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { plan: DodoPlan }) => data)
  .handler(
    async ({
      data,
      context,
    }): Promise<{ checkoutUrl: string | null }> => {
      // Blocked while an admin is impersonating this account (support mode).
      const { assertNotImpersonating } = await import("./impersonation.server");
      await assertNotImpersonating(context.userId);
      const plan: DodoPlan = data.plan === "annual" ? "annual" : "monthly";
      const { isDodoCheckoutConfigured, createDodoCheckoutSession } =
        await import("./dodo.server");
      if (!isDodoCheckoutConfigured(plan)) {
        return { checkoutUrl: null }; // UI falls back to Lemon Squeezy
      }

      const { supabaseAdmin } = await import(
        "@/integrations/supabase/client.server"
      );
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("email, full_name")
        .eq("id", context.userId)
        .maybeSingle();

      const session = await createDodoCheckoutSession({
        plan,
        userId: context.userId,
        email: profile?.email ?? null,
        name: profile?.full_name ?? null,
        returnUrl: `${SITE_URL}/panel/cuenta?pago=ok`,
        cancelUrl: `${SITE_URL}/precios`,
      });
      return { checkoutUrl: session.checkoutUrl };
    },
  );

// Cancel the caller's Dodo subscription at the end of the paid period.
// Returns { scheduled: false } when the user has no Dodo subscription on
// file (manual grant or legacy Lemon) so the UI can run the old local
// downgrade instead. Pro stays on until the subscription.cancelled
// webhook arrives at period end, matching the refund policy.
export const cancelDodoSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<{ scheduled: boolean }> => {
      // Blocked while an admin is impersonating this account (support mode).
      const { assertNotImpersonating } = await import("./impersonation.server");
      await assertNotImpersonating(context.userId);
      const { supabaseAdmin } = await import(
        "@/integrations/supabase/client.server"
      );
      const { data: profile, error } = await supabaseAdmin
        .from("profiles")
        .select("dodo_subscription_id")
        .eq("id", context.userId)
        .maybeSingle();
      // Column missing (migration not run yet) or no Dodo sub: not ours.
      if (error || !profile?.dodo_subscription_id) {
        return { scheduled: false };
      }
      const { scheduleDodoCancellation } = await import("./dodo.server");
      await scheduleDodoCancellation(profile.dodo_subscription_id);
      return { scheduled: true };
    },
  );
