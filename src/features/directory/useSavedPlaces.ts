"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "milano-asia:saved-places-v1";

export function useSavedPlaces() {
  const [savedIds, setSavedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.every((item): item is string => typeof item === "string")
      ) {
        setSavedIds(parsed);
      }
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
  }, []);

  const toggleSaved = useCallback((placeId: string) => {
    setSavedIds((current) => {
      const exists = current.includes(placeId);
      const next = exists
        ? current.filter((id) => id !== placeId)
        : [...current, placeId];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const isSaved = useCallback(
    (placeId: string) => savedSet.has(placeId),
    [savedSet],
  );

  return { savedIds, isSaved, toggleSaved };
}
