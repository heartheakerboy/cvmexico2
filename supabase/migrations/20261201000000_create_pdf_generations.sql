-- Track every PDF generated from the CV editor, so admins can see who
-- generated how many PDFs. Run this in the Supabase SQL Editor.
-- (The app logs one row per successful PDF export; logging never blocks
-- the download itself.)

CREATE TABLE public.pdf_generations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  user_email TEXT,
  cv_id UUID,
  cv_title TEXT,
  template_id TEXT,
  template_name TEXT,
  plan TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.pdf_generations TO authenticated;
GRANT ALL ON public.pdf_generations TO service_role;

ALTER TABLE public.pdf_generations ENABLE ROW LEVEL SECURITY;

-- Users can log their own PDF generations (fire-and-forget from the editor).
CREATE POLICY "Users can insert their own PDF generations" ON public.pdf_generations
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Users can read their own rows.
CREATE POLICY "Users can read their own PDF generations" ON public.pdf_generations
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Admins can read every row (used by the admin report at /admin/pdfs).
CREATE POLICY "Admins can read all PDF generations" ON public.pdf_generations
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Indexes for the admin report (per-user counts + recent list).
CREATE INDEX pdf_generations_user_id_idx ON public.pdf_generations (user_id);
CREATE INDEX pdf_generations_created_at_idx ON public.pdf_generations (created_at DESC);
