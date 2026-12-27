import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Admin impersonation ("View as user") for support.
//
// Mechanism: the panel queries Supabase directly from the browser under
// RLS (auth.uid()), so a read-only "view as" mode would mean rewriting
// every panel query. Instead we do a real session swap: this server
// function (admin-only) mints a one-time magic-link token for the
// target user via the Supabase Auth admin API, and the browser exchanges
// it with verifyOtp. The admin's own session is stashed in
// sessionStorage by the client and restored on exit, at which point
// endImpersonation stamps the audit row.
//
// Safeguards:
// - assertAdmin (has_role) on both functions; non-admins rejected here.
// - Cannot impersonate yourself or another admin.
// - Audit row is inserted BEFORE the token is minted; if the insert
//   fails (e.g. migration not run) impersonation is refused outright.
//   No audit, no impersonation.
// - Sensitive server functions (account deletion, checkout, cancel)
//   check for an open audit row and refuse while impersonating; see
//   impersonation.server.ts. Password change is a direct client call
//   to Supabase Auth, so that one is blocked in the UI only.

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (!isAdmin) throw new Error("Forbidden: admin only");
}

export const startImpersonation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { targetUserId: string; reason?: string }) => data)
  .handler(
    async ({
      data,
      context,
    }): Promise<{ tokenHash: string; logId: string; targetEmail: string }> => {
      await assertAdmin(context);
      if (!data.targetUserId || data.targetUserId === context.userId) {
        throw new Error("You cannot impersonate yourself.");
      }

      const { supabaseAdmin } = await import(
        "@/integrations/supabase/client.server"
      );

      const [{ data: targetProfile }, { data: targetRole }, { data: adminProfile }] =
        await Promise.all([
          supabaseAdmin
            .from("profiles")
            .select("id, email")
            .eq("id", data.targetUserId)
            .maybeSingle(),
          supabaseAdmin
            .from("user_roles")
            .select("role")
            .eq("user_id", data.targetUserId)
            .eq("role", "admin")
            .maybeSingle(),
          supabaseAdmin
            .from("profiles")
            .select("email")
            .eq("id", context.userId)
            .maybeSingle(),
        ]);

      if (!targetProfile?.email) throw new Error("Target user not found.");
      if (targetRole) {
        throw new Error("Admins cannot be impersonated.");
      }

      // Audit first. If this fails, nobody gets in.
      const { data: logRow, error: logError } = await supabaseAdmin
        .from("admin_impersonation_log" as any)
        .insert({
          admin_id: context.userId,
          admin_email: adminProfile?.email ?? null,
          target_user_id: data.targetUserId,
          target_email: targetProfile.email,
          reason: data.reason?.trim() ? data.reason.trim().slice(0, 500) : null,
        })
        .select("id")
        .single();
      if (logError || !logRow) {
        console.error("[impersonation] audit insert failed:", logError);
        throw new Error(
          "Impersonation blocked: audit log unavailable. Run migration 20261227130000_admin_impersonation.sql in Supabase first.",
        );
      }

      const { data: link, error: linkError } =
        await supabaseAdmin.auth.admin.generateLink({
          type: "magiclink",
          email: targetProfile.email,
        });
      const tokenHash = link?.properties?.hashed_token;
      if (linkError || !tokenHash) {
        // Close the audit row so it does not look like an open session.
        await supabaseAdmin
          .from("admin_impersonation_log" as any)
          .update({ ended_at: new Date().toISOString() })
          .eq("id", (logRow as any).id);
        throw new Error("Could not create impersonation session.");
      }

      return {
        tokenHash,
        logId: (logRow as any).id as string,
        targetEmail: targetProfile.email,
      };
    },
  );

// Called by the client AFTER the admin session has been restored, so
// the caller is the admin again and assertAdmin applies. Only the admin
// who opened the session can close its row.
export const endImpersonation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { logId: string }) => data)
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("admin_impersonation_log" as any)
      .update({ ended_at: new Date().toISOString() })
      .eq("id", data.logId)
      .eq("admin_id", context.userId)
      .is("ended_at", null);
    if (error) {
      console.error("[impersonation] audit close failed:", error);
      return { ok: false };
    }
    return { ok: true };
  });
