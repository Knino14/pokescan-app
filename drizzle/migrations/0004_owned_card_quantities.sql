CREATE TABLE public.owned_cards (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  card_id text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, card_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.owned_cards TO authenticated;
GRANT ALL ON public.owned_cards TO service_role;
ALTER TABLE public.owned_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own owned_cards select" ON public.owned_cards FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own owned_cards insert" ON public.owned_cards FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own owned_cards update" ON public.owned_cards FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own owned_cards delete" ON public.owned_cards FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE TRIGGER owned_cards_touch BEFORE UPDATE ON public.owned_cards
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();