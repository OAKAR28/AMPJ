"use client";

import { useEffect, useState } from "react";

/**
 * Keeps an overlay mounted briefly while its exit (fade-out / zoom-out)
 * animation finishes, avoiding abrupt unmounts.
 */
export function useAnimatedPresence<T>(
  value: T | null,
  exitDurationMs = 190,
): { renderedValue: T | null; isExiting: boolean } {
  const [renderedValue, setRenderedValue] = useState<T | null>(value);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (value !== null) {
      setRenderedValue(value);
      setIsExiting(false);
      return;
    }

    if (renderedValue === null) {
      return;
    }

    setIsExiting(true);
    const timer = window.setTimeout(() => {
      setRenderedValue(null);
      setIsExiting(false);
    }, exitDurationMs);

    return () => window.clearTimeout(timer);
  }, [value, exitDurationMs, renderedValue]);

  return { renderedValue, isExiting };
}
