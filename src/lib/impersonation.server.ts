// Server-side guard for sensitive actions while an admin is viewing a
// user's account in support (impersonation) mode.
//
// The impersonated session is a real user session, so the only way the
// server can tell is the audit log: an open row (ended_at is null,
// started within the 30-minute window) for this user means an admin is
// inside the account right now. Sensitive server functions call this
// and refuse to run in that case.
//
// Fail-open ONLY when the log table does not exist yet (migration not
// run): impersonation itself is blocked in that state (start refuses
// without an audit row), so no impersonation can be active and normal
// users must not be locked out of checkout/deletion.
export async function assertNotImpersonating(userId: string): Promise<void> {
  const { supabaseAdmin } = await import(
    "@/integrations/supabase/client.server"
  );
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("admin_impersonation_log" as any)
    .select("id")
    .eq("target_user_id", userId)
    .is("ended_at", null)
    .gte("started_at", cutoff)
    .limit(1);
  if (error) {
    console.warn(
      "[impersonation] audit log check failed (migration run?):",
      error.message,
    );
    return;
  }
  if (data && data.length > 0) {
    throw new Error(
      "Esta acción está deshabilitada en modo soporte (impersonación).",
    );
  }
}
