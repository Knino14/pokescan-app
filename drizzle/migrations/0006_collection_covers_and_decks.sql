ALTER TABLE public.collections ADD COLUMN IF NOT EXISTS cover text;
ALTER TABLE public.collections ADD CONSTRAINT collections_cover_len CHECK (cover IS NULL OR length(cover) <= 200000);

CREATE TABLE public.decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  cover text CHECK (cover IS NULL OR length(cover) <= 200000),
  cards jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(cards) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decks_user_idx ON public.decks (user_id, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.decks TO authenticated;
GRANT ALL ON public.decks TO service_role;

ALTER TABLE public.decks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own decks select" ON public.decks FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own decks insert" ON public.decks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own decks update" ON public.decks FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own decks delete" ON public.decks FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER decks_touch BEFORE UPDATE ON public.decks
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();