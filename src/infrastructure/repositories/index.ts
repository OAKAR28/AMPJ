import { PostgresPlaceRepository } from "./postgresPlaceRepository";
import {
  type IAppRepository,
  defaultPlaceRepository,
} from "./seedPlaceRepository";

const GLOBAL_PG_KEY = "__milanoAsiaPgRepo" as const;

type GlobalWithPg = typeof globalThis & {
  [GLOBAL_PG_KEY]?: { url: string; repo: PostgresPlaceRepository };
};

/**
 * Returns the active persistence repository:
 * - PostgresPlaceRepository (Neon / Supabase / any Postgres) whenever DATABASE_URL is configured.
 * - SeedPlaceRepository (local .data/state.json fallback) during local zero-config dev & Vitest runs.
 */
export function getPlaceRepository(): IAppRepository {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return defaultPlaceRepository;
  }

  const globalRef = globalThis as GlobalWithPg;
  if (globalRef[GLOBAL_PG_KEY]?.url === databaseUrl) {
    return globalRef[GLOBAL_PG_KEY].repo;
  }

  const repo = new PostgresPlaceRepository(databaseUrl);
  globalRef[GLOBAL_PG_KEY] = { url: databaseUrl, repo };
  return repo;
}
