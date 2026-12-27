import { supabase } from "@/integrations/supabase/client";

// Client side of admin impersonation ("View as user").
//
// start: stash the admin session in sessionStorage (tab-scoped, gone
// when the tab closes), exchange the one-time token minted by
// startImpersonation for the target user's session, remember the
// impersonation flag with a 30-minute expiry, hard-navigate to /panel
// so every query re-runs as the target user.
//
// exit: restore the stashed admin session, then ask the server to
// stamp ended_at on the audit row (caller is admin again by then),
// clear the flag, hard-navigate back to /admin/usuarios.

const FLAG_KEY = "cvai-impersonation";
const ADMIN_SESSION_KEY = "cvai-impersonation-admin-session";
export const IMPERSONATION_TTL_MS = 30 * 60 * 1000;

export type ImpersonationFlag = {
  logId: string;
  targetEmail: string;
  expiresAt: number;
};

export function getImpersonation(): ImpersonationFlag | null {
  try {
    const raw = sessionStorage.getItem(FLAG_KEY);
    if (!raw) return null;
    const flag = JSON.parse(raw) as ImpersonationFlag;
    if (!flag.logId || !flag.targetEmail || !flag.expiresAt) return null;
    return flag;
  } catch {
    return null;
  }
}

export function isImpersonating(): boolean {
  const flag = getImpersonation();
  return !!flag && flag.expiresAt > Date.now();
}

export async function beginImpersonation(
  targetUserId: string,
  reason?: string,
): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession();
  const adminSession = sessionData.session;
  if (!adminSession) throw new Error("No active admin session.");

  const { startImpersonation } = await import("./impersonation.functions");
  const { tokenHash, logId, targetEmail } = await startImpersonation({
    data: { targetUserId, reason },
  });

  sessionStorage.setItem(
    ADMIN_SESSION_KEY,
    JSON.stringify({
      access_token: adminSession.access_token,
      refresh_token: adminSession.refresh_token,
    }),
  );
  sessionStorage.setItem(
    FLAG_KEY,
    JSON.stringify({
      logId,
      targetEmail,
      expiresAt: Date.now() + IMPERSONATION_TTL_MS,
    } satisfies ImpersonationFlag),
  );

  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink",
  });
  if (error) {
    sessionStorage.removeItem(FLAG_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    throw error;
  }
  window.location.href = "/panel";
}

export async function exitImpersonation(): Promise<void> {
  const flag = getImpersonation();
  let restored = false;
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (raw) {
      const { access_token, refresh_token } = JSON.parse(raw);
      const { error } = await supabase.auth.setSession({
        access_token,
        refresh_token,
      });
      restored = !error;
    }
  } catch {
    restored = false;
  }
  sessionStorage.removeItem(FLAG_KEY);
  sessionStorage.removeItem(ADMIN_SESSION_KEY);

  if (restored && flag) {
    try {
      const { endImpersonation } = await import("./impersonation.functions");
      await endImpersonation({ data: { logId: flag.logId } });
    } catch (e) {
      console.warn("[impersonation] could not close audit row:", e);
    }
    window.location.href = "/admin/usuarios";
  } else {
    // Admin session could not be restored (expired/revoked): sign out
    // of the impersonated session rather than staying inside it.
    await supabase.auth.signOut({ scope: "local" });
    window.location.href = "/auth";
  }
}
