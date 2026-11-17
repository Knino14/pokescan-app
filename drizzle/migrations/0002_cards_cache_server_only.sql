DROP POLICY IF EXISTS "Card cache is public" ON public.cards_cache;
REVOKE ALL ON public.cards_cache FROM anon, authenticated;
GRANT ALL ON public.cards_cache TO service_role;