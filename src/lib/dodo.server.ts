// Dodo Payments server helpers (Merchant of Record replacing Lemon Squeezy).
//
// Raw REST calls on purpose: the repo has no `dodopayments` SDK dependency,
// and the two operations we need (create checkout session, schedule cancel)
// are single POST/PATCH calls. Webhook signature verification follows the
// manual Standard Webhooks steps from the Dodo docs:
// https://docs.dodopayments.com/developer-resources/webhooks
//
// Env vars (Vercel, server-only — never VITE_*):
//   DODO_PAYMENTS_API_KEY     Developer -> API Keys (dodo_test_… / dodo_live_…)
//   DODO_PAYMENTS_WEBHOOK_KEY Developer -> Webhooks endpoint signing secret (whsec_…)
//   DODO_PRODUCT_MONTHLY      product_id (pdt_…) of "CVAI Pro Mensual" $99 MXN/month
//   DODO_PRODUCT_ANNUAL       product_id (pdt_…) of "CVAI Pro Anual" $828 MXN/year
//   DODO_ENVIRONMENT          optional: "test" | "live". When unset, inferred
//                             from the API key prefix (dodo_test_ / dodo_live_),
//                             defaulting to live. Test keys only work on the
//                             test host and live keys only on the live host.

export type DodoPlan = "monthly" | "annual";

export function dodoApiBaseUrl(): string {
  const env = (process.env.DODO_ENVIRONMENT || "").toLowerCase();
  if (env === "test" || env === "test_mode") return "https://test.dodopayments.com";
  if (env === "live" || env === "live_mode") return "https://live.dodopayments.com";
  const key = process.env.DODO_PAYMENTS_API_KEY || "";
  if (key.startsWith("dodo_test_")) return "https://test.dodopayments.com";
  return "https://live.dodopayments.com";
}

export function dodoProductId(plan: DodoPlan): string | null {
  const id =
    plan === "annual"
      ? process.env.DODO_PRODUCT_ANNUAL
      : process.env.DODO_PRODUCT_MONTHLY;
  return id && id.trim() ? id.trim() : null;
}

/** True when checkout for this plan can run through Dodo (key + product set). */
export function isDodoCheckoutConfigured(plan: DodoPlan): boolean {
  return Boolean(process.env.DODO_PAYMENTS_API_KEY) && Boolean(dodoProductId(plan));
}

async function dodoFetch(path: string, init: RequestInit): Promise<any> {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY || "";
  const res = await fetch(`${dodoApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok) {
    const detail = json?.message || json?.error || text.slice(0, 200);
    throw new Error(`Dodo Payments API ${res.status}: ${detail}`);
  }
  return json;
}

/**
 * Create a hosted Checkout Session for a subscription product.
 * POST /checkouts — https://docs.dodopayments.com/api-reference/checkout-sessions/create
 * The CVAI user_id travels in metadata so the webhook can match the account
 * (same role Lemon's checkout[custom][user_id] played).
 */
export async function createDodoCheckoutSession(opts: {
  plan: DodoPlan;
  userId: string;
  email?: string | null;
  name?: string | null;
  returnUrl: string;
  cancelUrl: string;
}): Promise<{ checkoutUrl: string; sessionId: string }> {
  const productId = dodoProductId(opts.plan);
  if (!productId) throw new Error(`Dodo product not configured for plan ${opts.plan}`);

  const body: Record<string, unknown> = {
    product_cart: [{ product_id: productId, quantity: 1 }],
    metadata: { user_id: opts.userId, plan: opts.plan },
    return_url: opts.returnUrl,
    cancel_url: opts.cancelUrl,
  };
  if (opts.email) {
    body.customer = opts.name
      ? { email: opts.email, name: opts.name }
      : { email: opts.email };
  }

  const session = await dodoFetch("/checkouts", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!session?.checkout_url) {
    throw new Error("Dodo Payments no devolvió una URL de pago.");
  }
  return { checkoutUrl: session.checkout_url, sessionId: session.session_id };
}

/**
 * Schedule cancellation at the end of the paid period (the refund policy
 * promises Pro until the current cycle ends). The subscription.cancelled
 * webhook performs the actual downgrade when it takes effect.
 * PATCH /subscriptions/{id} with cancel_at_next_billing_date.
 */
export async function scheduleDodoCancellation(subscriptionId: string): Promise<void> {
  await dodoFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "PATCH",
    body: JSON.stringify({ cancel_at_next_billing_date: true }),
  });
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Verify a Dodo webhook delivery (Standard Webhooks):
 * signed content is `{webhook-id}.{webhook-timestamp}.{raw body}`,
 * HMAC-SHA256 with the base64-decoded secret after the `whsec_` prefix,
 * compared against every `v1,<base64>` entry in `webhook-signature`.
 * Rejects timestamps more than 5 minutes from now (replay protection).
 */
export async function verifyDodoWebhookSignature(opts: {
  secret: string;
  webhookId: string;
  webhookTimestamp: string;
  webhookSignature: string;
  rawBody: string;
}): Promise<boolean> {
  const { secret, webhookId, webhookTimestamp, webhookSignature, rawBody } = opts;
  if (!secret || !webhookId || !webhookTimestamp || !webhookSignature) return false;

  const ts = Number(webhookTimestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;

  let keyBytes: Uint8Array;
  try {
    keyBytes = base64ToBytes(secret.startsWith("whsec_") ? secret.slice(6) : secret);
  } catch {
    return false;
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signedContent = encoder.encode(`${webhookId}.${webhookTimestamp}.${rawBody}`);

  for (const entry of webhookSignature.split(" ")) {
    const [version, sig] = entry.split(",");
    if (version !== "v1" || !sig) continue;
    try {
      const ok = await crypto.subtle.verify(
        "HMAC",
        key,
        base64ToBytes(sig) as BufferSource,
        signedContent,
      );
      if (ok) return true;
    } catch {
      /* malformed signature entry — keep checking the rest */
    }
  }
  return false;
}
