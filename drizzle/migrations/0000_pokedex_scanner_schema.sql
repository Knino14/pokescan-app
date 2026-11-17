-- Profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  trainer_name text NOT NULL DEFAULT 'Entrenador',
  currency text NOT NULL DEFAULT 'MXN',
  price_source text NOT NULL DEFAULT 'tcgplayer',
  theme text NOT NULL DEFAULT 'dark',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own profile select" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Own profile update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, trainer_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(left(trim(NEW.raw_user_meta_data->>'trainer_name'), 40), ''), 'Entrenador')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Scans (history)
CREATE TABLE public.scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  card_id text NOT NULL,
  card jsonb NOT NULL,
  language text NOT NULL DEFAULT 'EN',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scans_user_idx ON public.scans(user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scans TO authenticated;
GRANT ALL ON public.scans TO service_role;
ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own scans select" ON public.scans FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own scans insert" ON public.scans FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own scans update" ON public.scans FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own scans delete" ON public.scans FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Collections
CREATE TABLE public.collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX collections_user_idx ON public.collections(user_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collections TO authenticated;
GRANT ALL ON public.collections TO service_role;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own collections select" ON public.collections FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own collections insert" ON public.collections FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own collections update" ON public.collections FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own collections delete" ON public.collections FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE TRIGGER collections_touch BEFORE UPDATE ON public.collections
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Collection cards
CREATE TABLE public.collection_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id uuid NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  card_id text NOT NULL,
  card jsonb NOT NULL,
  language text NOT NULL DEFAULT 'EN',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX collection_cards_col_idx ON public.collection_cards(collection_id, created_at DESC);
CREATE INDEX collection_cards_user_idx ON public.collection_cards(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collection_cards TO authenticated;
GRANT ALL ON public.collection_cards TO service_role;
ALTER TABLE public.collection_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own collection cards select" ON public.collection_cards FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own collection cards insert" ON public.collection_cards FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_id AND c.user_id = auth.uid()));
CREATE POLICY "Own collection cards update" ON public.collection_cards FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own collection cards delete" ON public.collection_cards FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Shared card cache (catalog data, written by server only)
CREATE TABLE public.cards_cache (
  id text NOT NULL,
  locale text NOT NULL DEFAULT 'en',
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, locale)
);
GRANT SELECT ON public.cards_cache TO anon, authenticated;
GRANT ALL ON public.cards_cache TO service_role;
ALTER TABLE public.cards_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Card cache is public" ON public.cards_cache FOR SELECT TO anon, authenticated USING (true);