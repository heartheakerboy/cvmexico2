import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { sendTemplateEmail } from "./lib/smtp.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

import { supabase } from "@/integrations/supabase/client";
import { getStaticCities } from "@/lib/cities-data";
import { TEMPLATES } from "@/lib/resume/registry";
import { getTemplateUrl } from "@/lib/resume/template-routes";
import { submitToIndexNow, INDEXNOW_KEY } from "@/lib/indexnow";
import { handleAuthRequest } from "@/lib/auth-d1/routes.server";

async function serveSitemap(): Promise<Response> {
  const base = "https://www.cvai.com.mx";
  
  const staticPages = [
    "",
    "/plantillas",
    "/curriculum-vitae",
    "/ats-checker",
    "/blog",
    "/precios",
    "/contacto",
    "/sobre-nosotros",
    "/ejemplos",
    "/herramientas",
    "/empleos",
    "/calculadora-sueldo-neto",
    "/calculadora-finiquito",
    "/generador-carta-renuncia",
    "/simulador-entrevista",
    "/terminos",
    "/privacidad",
    "/aviso-legal",
    "/reembolso",
    "/cookies",
    "/transparencia-ia",
    "/facturacion-pagos",
  ];

  // All 80+ template pages (both dedicated and /plantillas/:id)
  const templatePages = TEMPLATES.map((t) => getTemplateUrl(t.id));

  let dbPages: string[] = [];
  try {
    const { data } = await supabase
      .from("seo_pages")
      .select("path")
      .eq("noindex", false);
    if (data) {
      dbPages = data.map((p) => p.path).filter((p) => p && p.startsWith("/"));
    }
  } catch (e) {
    console.error("Error fetching SEO pages for sitemap in server.ts:", e);
  }

  const defaultBlogPages = [
    "/blog/como-hacer-un-curriculum-vitae-mexico",
    "/blog/10-ejemplos-de-curriculum-vitae-para-diferentes-trabajos",
    "/blog/que-es-un-curriculum-ats-como-hacer-cv-compatible",
    "/blog/errores-carta-presentacion",
  ];

  let blogPages: string[] = [...defaultBlogPages];
  try {
    const { data: posts } = await supabase
      .from("blog_posts")
      .select("slug")
      .eq("status", "publicado");
    if (posts && posts.length > 0) {
      for (const p of posts) {
        if (p.slug && !blogPages.includes(`/blog/${p.slug}`)) {
          blogPages.push(`/blog/${p.slug}`);
        }
      }
    }
  } catch (e) {
    console.error("Error fetching blog posts for sitemap in server.ts:", e);
  }

  const cityPages = getStaticCities().map((c) => `/resume/${c.slug}`);

  const allPaths = Array.from(
    new Set([...staticPages, ...templatePages, ...blogPages, ...dbPages, ...cityPages])
  ).filter((path) => !path.startsWith("/guias"));

  const today = new Date().toISOString().split("T")[0];

  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...allPaths.map(
      (path) => `  <url>\n    <loc>${base}${path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`
    ),
    `</urlset>`,
  ].join("\n");

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=18000",
    },
  });
}

async function verifyLemonSqueezySignature(
  secret: string,
  signature: string,
  payloadText: string
): Promise<boolean> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const signatureBytes = new Uint8Array(
    signature.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) || []
  );
  return await crypto.subtle.verify(
    "HMAC",
    key,
    signatureBytes,
    encoder.encode(payloadText)
  );
}

async function handleLemonSqueezyWebhook(request: Request): Promise<Response> {
  const signature = request.headers.get("x-signature") || request.headers.get("X-Signature") || "";
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET || "";
  const bodyText = await request.text();

  if (secret) {
    const verified = await verifyLemonSqueezySignature(secret, signature, bodyText);
    if (!verified) {
      console.warn("[LemonSqueezy Webhook] Invalid signature");
      return new Response("Invalid signature", { status: 401 });
    }
  }

  let payload: any;
  try {
    payload = JSON.parse(bodyText);
  } catch (e) {
    return new Response("Invalid JSON payload", { status: 400 });
  }

  const eventName = payload.meta?.event_name;
  const customData = payload.meta?.custom_data || {};
  let userId = customData.user_id || customData.userId;
  
  const attr = payload.data?.attributes || {};
  const email = attr.user_email || attr.customer_email;

  console.log(`[LemonSqueezy Webhook] Event: ${eventName}, User ID: ${userId}, Email: ${email}`);

  // Resolve user if not provided in customData
  if (!userId && email) {
    const { data: userProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (userProfile) {
      userId = userProfile.id;
    }
  }

  if (!userId) {
    console.error("[LemonSqueezy Webhook] User could not be identified");
    return new Response("User not found", { status: 400 });
  }

  // Handle subscription/order upgrades and demotions
  if (
    eventName === "subscription_created" ||
    eventName === "subscription_updated" ||
    eventName === "order_created"
  ) {
    const status = attr.status;
    const isUpgrade = !status || status === "active" || status === "on_trial";

    if (isUpgrade) {
      // 1. Update user profile to pro. pro_until is cleared so a paid
      // plan is never expired by the manual-grant expiry job.
      const { error: upgradeError } = await supabase
        .from("profiles")
        .update({ plan: "pro", pro_until: null })
        .eq("id", userId);
      if (upgradeError) {
        await supabase.from("profiles").update({ plan: "pro" }).eq("id", userId);
      }

      // 2. Log invoice
      const amount = typeof attr.total === "number" ? attr.total / 100 : (attr.price / 100 || 149);
      const currency = attr.currency || "MXN";
      const number = `LS-${payload.data?.id || Date.now()}`;
      
      const { data: existing } = await supabase
        .from("invoices")
        .select("id")
        .eq("number", number)
        .maybeSingle();

      if (!existing) {
        await supabase.from("invoices").insert({
          user_id: userId,
          number,
          concept: eventName.startsWith("subscription") ? "Suscripción Pro (LemonSqueezy)" : "Compra Pro (LemonSqueezy)",
          amount,
          currency,
          status: "pagado",
          method: attr.card_brand ? `Tarjeta (${attr.card_brand})` : "LemonSqueezy",
          period: eventName.startsWith("subscription") ? "Mensual" : "Pago único",
        });
      }

      // Send Pro Activated transactional email
      if (email) {
        try {
          await sendTemplateEmail({
            to: email,
            templateSlug: "pro-activated",
            variables: {
              name: attr.user_name || "Usuario",
              planName: eventName.startsWith("subscription") ? "Suscripción Pro Mensual" : "Acceso Pro Vitalicio",
              amount: `$${amount} ${currency}`,
              link: "https://cvai.com.mx/panel",
              year: new Date().getFullYear().toString(),
            },
          });
        } catch (e) {
          console.warn("[LemonSqueezy Webhook] Could not send confirmation email:", e);
        }
      }
    } else if (status === "expired" || status === "unpaid") {
      // Demote to free if unpaid or expired
      const { error: demoteError } = await supabase
        .from("profiles")
        .update({ plan: "free", pro_until: null })
        .eq("id", userId);
      if (demoteError) {
        await supabase.from("profiles").update({ plan: "free" }).eq("id", userId);
      }
    }
  } else if (eventName === "subscription_expired" || eventName === "subscription_unpaid") {
    // Demote to free
    const { error: demoteError } = await supabase
      .from("profiles")
      .update({ plan: "free", pro_until: null })
      .eq("id", userId);
    if (demoteError) {
      await supabase.from("profiles").update({ plan: "free" }).eq("id", userId);
    }
  }

  return new Response("Webhook processed", { status: 200 });
}


// ---------------------------------------------------------------------------
// Dodo Payments webhook (Merchant of Record replacing Lemon Squeezy).
// Endpoint: POST /api/dodo-webhook — register this URL under
// Developer -> Webhooks in the Dodo dashboard and subscribe to the
// subscription.* events. Signature: Standard Webhooks (see dodo.server.ts).
// Access rules mirror the Lemon handler: paid Pro has pro_until = NULL so
// the manual-grant expiry job never touches it, and a still-valid manual
// grant (pro_until in the future) is never stripped by a Dodo event.
// ---------------------------------------------------------------------------
async function handleDodoWebhook(request: Request): Promise<Response> {
  const { verifyDodoWebhookSignature } = await import("./lib/dodo.server");
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY || "";
  const bodyText = await request.text();

  if (!secret) {
    console.error("[Dodo Webhook] DODO_PAYMENTS_WEBHOOK_KEY not set");
    return new Response("Webhook not configured", { status: 503 });
  }
  const verified = await verifyDodoWebhookSignature({
    secret,
    webhookId: request.headers.get("webhook-id") || "",
    webhookTimestamp: request.headers.get("webhook-timestamp") || "",
    webhookSignature: request.headers.get("webhook-signature") || "",
    rawBody: bodyText,
  });
  if (!verified) {
    console.warn("[Dodo Webhook] Invalid signature");
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(bodyText);
  } catch {
    return new Response("Invalid JSON payload", { status: 400 });
  }

  const eventName: string = payload.type || "";
  const data = payload.data || {};
  // Only subscription events drive access; acknowledge everything else so
  // Dodo stops retrying (payment.succeeded arrives alongside renewed).
  if (!eventName.startsWith("subscription.")) {
    return new Response("Ignored", { status: 200 });
  }

  const email: string | undefined = data.customer?.email;
  let userId: string | undefined =
    data.metadata?.user_id || data.metadata?.userId;

  if (!userId && email) {
    const { data: userProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (userProfile) userId = userProfile.id;
  }
  if (!userId) {
    console.error(`[Dodo Webhook] User could not be identified (${eventName})`);
    return new Response("User not found", { status: 400 });
  }

  console.log(
    `[Dodo Webhook] Event: ${eventName}, User ID: ${userId}, Subscription: ${data.subscription_id}, Status: ${data.status}`,
  );

  // Current profile state drives the safety guards below. The dodo_* columns
  // may not exist until the migration runs; fall back gracefully.
  let profile: any = null;
  {
    const { data: row, error } = await supabase
      .from("profiles")
      .select("plan, pro_until, dodo_subscription_id")
      .eq("id", userId)
      .maybeSingle();
    if (!error) profile = row;
    else {
      const { data: fallback } = await supabase
        .from("profiles")
        .select("plan, pro_until")
        .eq("id", userId)
        .maybeSingle();
      profile = fallback;
    }
  }
  const manualGrantActive =
    profile?.plan === "pro" &&
    profile?.pro_until &&
    new Date(profile.pro_until).getTime() > Date.now();
  const storedSubId: string | null = profile?.dodo_subscription_id ?? null;
  const isCurrentSub =
    !storedSubId || !data.subscription_id || storedSubId === data.subscription_id;

  async function setPlan(plan: "pro" | "free", extra: Record<string, unknown> = {}) {
    const { error } = await supabase
      .from("profiles")
      .update({ plan, pro_until: null, ...extra })
      .eq("id", userId);
    if (error) {
      // Column(s) missing (migration not run): plan-only update, like Lemon.
      await supabase.from("profiles").update({ plan }).eq("id", userId);
    }
  }

  const GRANT_EVENTS = new Set([
    "subscription.active",
    "subscription.renewed",
    "subscription.unpaused",
    "subscription.reactivated",
  ]);
  const REVOKE_EVENTS = new Set([
    "subscription.on_hold",
    "subscription.cancelled",
    "subscription.expired",
    "subscription.paused",
  ]);

  let action: "grant" | "revoke" | "none" = "none";
  if (GRANT_EVENTS.has(eventName)) action = "grant";
  else if (REVOKE_EVENTS.has(eventName)) action = "revoke";
  else if (eventName === "subscription.updated") {
    // Real-time sync from the payload status. past_due keeps access
    // (grace period); pending means checkout not finished yet.
    if (data.status === "active" || data.status === "past_due") action = "grant";
    else if (["on_hold", "cancelled", "expired", "paused"].includes(data.status))
      action = "revoke";
  }
  // subscription.failed: creation never succeeded, access was never granted
  // by this subscription — never revoke on it (a manual grant or another
  // subscription may be what keeps the user Pro). past_due: grace, keep.

  if (action === "grant") {
    await setPlan("pro", {
      dodo_subscription_id: data.subscription_id ?? storedSubId,
      dodo_customer_id: data.customer?.customer_id ?? undefined,
    });

    // Invoice row on renewal payments (renewed also fires for the first
    // charge, carrying payment_id). Deduped by invoice number like Lemon.
    if (eventName === "subscription.renewed" && data.payment_id) {
      const amount =
        typeof data.recurring_pre_tax_amount === "number"
          ? data.recurring_pre_tax_amount / 100
          : 0;
      const currency = data.currency || "MXN";
      const number = `DODO-${data.payment_id}`;
      const { data: existing } = await supabase
        .from("invoices")
        .select("id")
        .eq("number", number)
        .maybeSingle();
      if (!existing) {
        await supabase.from("invoices").insert({
          user_id: userId,
          number,
          concept: "Suscripción Pro (Dodo Payments)",
          amount,
          currency,
          status: "pagado",
          method: "Dodo Payments",
          period: data.payment_frequency_interval === "Year" ? "Anual" : "Mensual",
        });
      }
    }

    if (eventName === "subscription.active" && email) {
      try {
        const amount =
          typeof data.recurring_pre_tax_amount === "number"
            ? data.recurring_pre_tax_amount / 100
            : 0;
        await sendTemplateEmail({
          to: email,
          templateSlug: "pro-activated",
          variables: {
            name: data.customer?.name || "Usuario",
            planName:
              data.payment_frequency_interval === "Year"
                ? "Suscripción Pro Anual"
                : "Suscripción Pro Mensual",
            amount: `$${amount} ${data.currency || "MXN"}`,
            link: "https://cvai.com.mx/panel",
            year: new Date().getFullYear().toString(),
          },
        });
      } catch (e) {
        console.warn("[Dodo Webhook] Could not send confirmation email:", e);
      }
    }
  } else if (action === "revoke") {
    if (!isCurrentSub) {
      console.log("[Dodo Webhook] Ignoring revoke from superseded subscription");
    } else if (manualGrantActive) {
      console.log("[Dodo Webhook] Manual Pro grant still valid; not downgrading");
    } else {
      await setPlan("free");
    }
  }

  return new Response("Webhook processed", { status: 200 });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    if (env && typeof env === "object") {
      for (const [key, value] of Object.entries(env)) {
        if (typeof value === "string" && !process.env[key]) {
          process.env[key] = value;
        }
      }
    }
    try {
      const url = new URL(request.url);
      const normalizedPath = url.pathname.replace(/\/+$/, "") || "/";

      // 301 Permanent Redirects for retired legacy guide pages
      const LEGACY_GUIDE_REDIRECTS: Record<string, string> = {
        "/guias/como-hacer-un-cv": "/blog/como-hacer-un-curriculum-vitae-mexico",
        "/guias/cv-sin-experiencia": "/blog/10-ejemplos-de-curriculum-vitae-para-diferentes-trabajos",
        "/guias/cv-ats": "/blog/que-es-un-curriculum-ats-como-hacer-cv-compatible",
      };

      if (LEGACY_GUIDE_REDIRECTS[normalizedPath]) {
        const destination = LEGACY_GUIDE_REDIRECTS[normalizedPath] + url.search;
        return new Response(null, {
          status: 301,
          headers: {
            Location: destination,
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      }

      if (url.pathname === `/${INDEXNOW_KEY}.txt` || url.pathname === "/3df992ba5d7d458f8bc3663211f2a46f.txt") {
        return new Response(INDEXNOW_KEY, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }

      if (url.pathname === "/api/indexnow") {
        if (request.method === "POST") {
          try {
            const body = (await request.json()) as any;
            const urls = Array.isArray(body?.urls)
              ? body.urls
              : body?.url
              ? [body.url]
              : [];
            const host = body?.host || "www.cvai.com.mx";
            const result = await submitToIndexNow(urls, host);
            return new Response(JSON.stringify(result), {
              status: result.success ? 200 : (result.status || 500),
              headers: { "Content-Type": "application/json; charset=utf-8" },
            });
          } catch (err: any) {
            return new Response(
              JSON.stringify({ success: false, message: err?.message || "Invalid JSON payload" }),
              {
                status: 400,
                headers: { "Content-Type": "application/json; charset=utf-8" },
              }
            );
          }
        }

        return new Response(
          JSON.stringify({
            status: "active",
            protocol: "IndexNow",
            key: INDEXNOW_KEY,
            keyLocation: `https://www.cvai.com.mx/${INDEXNOW_KEY}.txt`,
            endpoints: ["https://api.indexnow.org/indexnow", "https://www.bing.com/indexnow"],
          }),
          {
            headers: { "Content-Type": "application/json; charset=utf-8" },
          }
        );
      }

      if (url.pathname === "/sitemap.xml") {
        return await serveSitemap();
      }

      if (url.pathname === "/api/lemonsqueezy-webhook" && request.method === "POST") {
        return await handleLemonSqueezyWebhook(request);
      }

      if (url.pathname === "/api/dodo-webhook" && request.method === "POST") {
        return await handleDodoWebhook(request);
      }

      // Phase 3 (parallel build): custom D1 auth endpoints. Old Supabase auth untouched.
      if (url.pathname.startsWith("/api/auth/")) {
        const authRes = await handleAuthRequest(request, env);
        if (authRes) return authRes;
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};


