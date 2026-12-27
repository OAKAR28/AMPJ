"use client";

import { THEME_STORAGE_KEY } from "@/features/theme/themeConfig";
import { Check, Trash2 } from "lucide-react";
import { useState } from "react";

const SAVED_PLACES_KEY = "milano-asia-saved-v1";

export function LegalClearStorageButton() {
  const [cleared, setCleared] = useState(false);

  function handleClear(): void {
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
      window.localStorage.removeItem(SAVED_PLACES_KEY);
      setCleared(true);
    } catch {
      // Ignore restricted storage contexts
    }
  }

  return (
    <button
      type="button"
      onClick={handleClear}
      className="btn-glass-hover inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-[13.5px] font-semibold text-ink whitespace-nowrap"
    >
      {cleared ? (
        <>
          <Check className="h-4 w-4 text-open" strokeWidth={1.75} />
          Local browser data cleared
        </>
      ) : (
        <>
          <Trash2 className="h-4 w-4 text-ink-muted" strokeWidth={1.5} />
          Clear saved theme &amp; bookmarks
        </>
      )}
    </button>
  );
}
