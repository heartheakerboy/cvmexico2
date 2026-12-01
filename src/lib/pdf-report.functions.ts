import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/** One row per user: who generated how many PDFs. */
export type PdfUserRow = {
  userId: string;
  name: string;
  email: string;
  plan: string;
  count: number;
  lastGenerated: string;
};

/** One row per generated PDF (most recent first). */
export type PdfRecentRow = {
  id: string;
  userId: string;
  name: string;
  email: string;
  cvTitle: string;
  templateName: string;
  plan: string;
  createdAt: string;
};

export type PdfReport = {
  totals: { total: number; today: number; users: number };
  perUser: PdfUserRow[];
  recent: PdfRecentRow[];
};

const ReportInput = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  search: z.string().optional(),
});

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (!isAdmin) throw new Error("Forbidden");
}

export const getPdfReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ReportInput.parse(d))
  .handler(async ({ data, context }): Promise<PdfReport> => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let q = supabaseAdmin
      .from("pdf_generations")
      .select("id, user_id, user_email, cv_id, cv_title, template_id, template_name, plan, created_at");
    if (data.from) q = q.gte("created_at", `${data.from}T00:00:00.000Z`);
    if (data.to) q = q.lte("created_at", `${data.to}T23:59:59.999Z`);
    q = q.order("created_at", { ascending: false }).limit(1000);
    const { data: rows } = await q;
    const gens = (rows ?? []) as Array<{
      id: string;
      user_id: string;
      user_email: string | null;
      cv_id: string | null;
      cv_title: string | null;
      template_id: string | null;
      template_name: string | null;
      plan: string | null;
      created_at: string;
    }>;

    // Enrich with the profile (name + current plan); fall back to what was
    // stored on the row itself.
    const ids = Array.from(new Set(gens.map((g) => g.user_id)));
    const { data: profs } = ids.length
      ? await supabaseAdmin.from("profiles").select("id, full_name, email, plan").in("id", ids)
      : { data: [] as any[] };
    const pById = new Map((profs ?? []).map((p: any) => [p.id, p]));

    const enriched = gens.map((g) => {
      const p = pById.get(g.user_id) as any | undefined;
      return {
        ...g,
        name: p?.full_name || g.user_email || "—",
        email: p?.email || g.user_email || "—",
        plan: p?.plan || g.plan || "free",
      };
    });

    // Search across name, email, CV title and template (case-insensitive).
    const needle = (data.search ?? "").trim().toLowerCase();
    const filtered = needle
      ? enriched.filter((g) =>
          [g.name, g.email, g.cv_title ?? "", g.template_name ?? ""]
            .some((v) => v.toLowerCase().includes(needle)),
        )
      : enriched;

    const today = new Date().toISOString().slice(0, 10);
    const byUser = new Map<string, PdfUserRow>();
    for (const g of filtered) {
      const cur = byUser.get(g.user_id);
      if (cur) {
        cur.count += 1;
        if (g.created_at > cur.lastGenerated) cur.lastGenerated = g.created_at;
      } else {
        byUser.set(g.user_id, {
          userId: g.user_id,
          name: g.name,
          email: g.email,
          plan: g.plan,
          count: 1,
          lastGenerated: g.created_at,
        });
      }
    }

    return {
      totals: {
        total: filtered.length,
        today: filtered.filter((g) => g.created_at.slice(0, 10) === today).length,
        users: byUser.size,
      },
      perUser: Array.from(byUser.values()).sort((a, b) => b.count - a.count),
      recent: filtered.slice(0, 100).map((g) => ({
        id: g.id,
        userId: g.user_id,
        name: g.name,
        email: g.email,
        cvTitle: g.cv_title || "—",
        templateName: g.template_name || g.template_id || "—",
        plan: g.plan,
        createdAt: g.created_at,
      })),
    };
  });
