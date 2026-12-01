import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Log one PDF generation to the `pdf_generations` table so the admin
 * report (/admin/pdfs) can show who generated how many PDFs.
 *
 * Fire-and-forget: this function NEVER throws. Logging must never break
 * the export itself — call it with `void` and without awaiting it.
 */
export type PdfGenerationInput = {
  userId: string;
  userEmail?: string | null;
  cvId?: string | null;
  cvTitle?: string | null;
  templateId?: string | null;
  templateName?: string | null;
};

export async function logPdfGeneration(
  supabase: SupabaseClient<Database>,
  input: PdfGenerationInput,
): Promise<void> {
  try {
    // Plan at the moment of the export (best effort — null if unreadable).
    let plan: string | null = null;
    try {
      const { data } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", input.userId)
        .maybeSingle();
      plan = (data as { plan?: string | null } | null)?.plan ?? null;
    } catch {
      // Plan stays null — the row is still logged.
    }

    const { error } = await supabase.from("pdf_generations").insert({
      user_id: input.userId,
      user_email: input.userEmail ?? null,
      cv_id: input.cvId ?? null,
      cv_title: input.cvTitle ?? null,
      template_id: input.templateId ?? null,
      template_name: input.templateName ?? null,
      plan,
    });
    if (error) {
      console.warn("[pdf-tracking] Could not log PDF generation:", error.message);
    }
  } catch (err) {
    console.warn("[pdf-tracking] Could not log PDF generation:", err);
  }
}
