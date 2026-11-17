import { queryOptions } from "@tanstack/react-query";
import { getArtistCards, getCard, getHomeFeed, getPriceComparison, getRates } from "@/lib/pokemon/catalog.functions";
import type { Locale } from "@/lib/pokemon/types";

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
