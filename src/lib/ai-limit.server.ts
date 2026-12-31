// Daily AI usage limits (Pro gating) + rate limits for public endpoints.
//
// Logged-in AI tools call enforceAiDailyLimit() before generating:
//   - Free plan: FREE_DAILY_AI_LIMIT generations/day
//   - Pro plan:  PRO_DAILY_AI_LIMIT generations/day (abuse guard)
//   - The only per-user override is the admin block switch
//     (ai_user_limits.disabled) for abuse. There is no credit system.
// Counting is atomic via the increment_ai_daily_usage RPC
// (migration 20261224130000). If that migration has not run yet, the
// check fails open with a warning so tools keep working.
//
// Public endpoints (no login) call checkPublicRateLimit() with an
// IP-based key; over the limit they degrade gracefully instead of
// spending AI/email quota.
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const FREE_DAILY_AI_LIMIT = 10;
export const PRO_DAILY_AI_LIMIT = 200;
export const PUBLIC_ATS_DAILY_LIMIT = 10;
export const ATS_EMAIL_DAILY_LIMIT = 5;
export const ATS_EMAIL_PER_RECIPIENT_DAILY_LIMIT = 3;

export async function enforceAiDailyLimit(userId: string): Promise<void> {
  let limitError: string | null = null;
  try {
    let prof: { plan: string | null; pro_until?: string | null } | null = null;
    const profRes = await supabaseAdmin
      .from("profiles")
      .select("plan, pro_until")
      .eq("id", userId)
      .maybeSingle();
    prof = profRes.data;
    if (!prof && profRes.error) {
      // pro_until column may not exist yet (manual-Pro migration pending)
      const fallback = await supabaseAdmin
        .from("profiles")
        .select("plan")
        .eq("id", userId)
        .maybeSingle();
      prof = fallback.data;
    }
    const { data: lim } = await supabaseAdmin
      .from("ai_user_limits")
      .select("disabled")
      .eq("user_id", userId)
      .maybeSingle();

    if (lim?.disabled) {
      limitError =
        "Tu acceso a las herramientas de IA está desactivado. Contacta a soporte si crees que es un error.";
    } else {
      const isPro =
        prof?.plan === "pro" &&
        (!prof.pro_until || new Date(prof.pro_until).getTime() > Date.now());
      const limit = isPro ? PRO_DAILY_AI_LIMIT : FREE_DAILY_AI_LIMIT;
      const { data: count, error } = await supabaseAdmin.rpc("increment_ai_daily_usage", {
        p_user_id: userId,
      });
      if (error) {
        console.warn("[ai-limit] counter unavailable, allowing request:", error.message);
      } else if (typeof count === "number" && count > limit) {
        limitError = isPro
          ? `Alcanzaste el límite diario de IA de tu plan Pro (${limit}/día). Inténtalo mañana.`
          : `Alcanzaste el límite diario de IA del plan gratuito (${limit}/día). Actualiza a Pro para ampliarlo o inténtalo mañana.`;
      }
    }
  } catch (err) {
    console.warn("[ai-limit] check failed, allowing request:", err);
  }
  if (limitError) throw new Error(limitError);
}

export function clientIp(): string {
  try {
    const req = getRequest();
    const xff = req.headers.get("x-forwarded-for");
    return xff?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  } catch {
    return "unknown";
  }
}

/** Returns true when the call is within the daily limit for `key`. */
export async function checkPublicRateLimit(key: string, limit: number): Promise<boolean> {
  try {
    const { data: count, error } = await supabaseAdmin.rpc("increment_public_rate_limit", {
      p_key: key,
    });
    if (error) {
      console.warn("[rate-limit] counter unavailable, allowing request:", error.message);
      return true;
    }
    return typeof count !== "number" || count <= limit;
  } catch (err) {
    console.warn("[rate-limit] check failed, allowing request:", err);
    return true;
  }
}

/**
 * Log a public-tool AI call so admin tool-usage stats are complete.
 * Public tools work without login, so userId is usually null (guest).
 * When the visitor happens to be logged in, pass their userId so the
 * admin History can attribute the call instead of showing a guest row.
 */
export async function logPublicAiUsage(args: {
  userId?: string | null;
  feature: string;
  model: string;
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
  responseMs: number;
  status?: "success" | "failed";
}): Promise<void> {
  try {
    const input = Math.max(0, Math.round(args.usage?.inputTokens ?? 0));
    const output = Math.max(0, Math.round(args.usage?.outputTokens ?? 0));
    await supabaseAdmin.from("ai_usage_logs").insert({
      user_id: args.userId ?? null,
      feature: args.feature,
      model: args.model,
      input_tokens: input,
      output_tokens: output,
      total_tokens: Math.max(0, Math.round(args.usage?.totalTokens ?? input + output)),
      cost: 0,
      response_ms: Math.max(0, Math.round(args.responseMs)),
      status: args.status ?? "success",
      error: null,
      country: "México",
      plan: args.userId ? "registered" : "public",
    });
  } catch {
    // Never let logging break the response.
  }
}
