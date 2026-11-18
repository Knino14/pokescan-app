import { queryOptions } from "@tanstack/react-query";
import { getArtistCards, getCard, getCardsByIds, getHomeFeed, getPriceComparison, getRates, getSetDetail, searchAllCardsFn, searchCardsFn } from "@/lib/pokemon/catalog.functions";
import { getMexicoMarketFn } from "@/lib/pokemon/market.functions";
import type { LangCode, Locale } from "@/lib/pokemon/types";

export const homeFeedQuery = () =>
  queryOptions({ queryKey: ["home-feed"], queryFn: () => getHomeFeed(), staleTime: 1000 * 60 * 30 });

export const ratesQuery = () =>
  queryOptions({ queryKey: ["rates"], queryFn: () => getRates(), staleTime: 1000 * 60 * 60 });

export const cardQuery = (id: string, locale: Locale) =>
  queryOptions({
    queryKey: ["card", locale, id],
    queryFn: () => getCard({ data: { id, locale } }),
    staleTime: 1000 * 60 * 30,
  });

export const comparisonQuery = (id: string, locale: Locale) =>
  queryOptions({
    queryKey: ["comparison", locale, id],
    queryFn: () => getPriceComparison({ data: { id, locale } }),
    staleTime: 1000 * 60 * 30,
  });

export const artistQuery = (name: string) =>
  queryOptions({
    queryKey: ["artist", name],
    queryFn: () => getArtistCards({ data: { name } }),
    staleTime: 1000 * 60 * 60,
  });

export const setDetailQuery = (id: string) =>
  queryOptions({
    queryKey: ["set", id],
    queryFn: () => getSetDetail({ data: { id } }),
    staleTime: 1000 * 60 * 60,
  });

/** Full card details (rarity, prices) for one batch of up to 20 checklist ids. */
export const cardBatchQuery = (ids: string[]) =>
  queryOptions({
    queryKey: ["card-batch", ids.join(",")],
    queryFn: () => getCardsByIds({ data: { ids } }),
    staleTime: 1000 * 60 * 60,
  });

export const quickSearchQuery = (q: string) =>
  queryOptions({
    queryKey: ["quick-search", q.trim().toLowerCase()],
    queryFn: () => searchCardsFn({ data: { q } }),
    staleTime: 1000 * 60 * 10,
  });

export const searchAllQuery = (q: string) =>
  queryOptions({
    queryKey: ["search-all", q.trim().toLowerCase()],
    queryFn: () => searchAllCardsFn({ data: { q } }),
    staleTime: 1000 * 60 * 10,
  });

export const mexicoMarketQuery = (card: { id: string; name: string; number: string; setTotal: number | null }, lang: LangCode) =>
  queryOptions({
    queryKey: ["mx-market", card.id, lang],
    queryFn: () => getMexicoMarketFn({ data: { name: card.name, number: card.number, setTotal: card.setTotal, lang } }),
    staleTime: 1000 * 60 * 30,
    retry: false,
  });
