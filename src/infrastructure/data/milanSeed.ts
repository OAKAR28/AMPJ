import { type Place, PlaceSchema } from "@/domain/entities/place.schema";
import osmSnapshot from "./milanOsmSnapshot.json";

export interface MilanDatasetMetadata {
  source: string;
  attribution: string;
  fetchedAt: string;
  stats: {
    total: number;
    restaurants: number;
    markets: number;
    paoloSarpi: number;
    paoloSarpiRestaurants: number;
    paoloSarpiMarkets: number;
  };
}

export const MILAN_OSM_METADATA: MilanDatasetMetadata = {
  source: osmSnapshot.source,
  attribution: osmSnapshot.attribution,
  fetchedAt: osmSnapshot.fetchedAt,
  stats: osmSnapshot.stats,
};

export const MILAN_SEED_PLACES: readonly Place[] = PlaceSchema.array().parse(
  osmSnapshot.places,
);
