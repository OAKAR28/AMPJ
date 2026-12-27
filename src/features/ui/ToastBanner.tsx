"use client";

import { Check } from "lucide-react";
import { useAnimatedPresence } from "./useAnimatedPresence";

interface ToastBannerProps {
  message: string | null;
}

export function ToastBanner({ message }: ToastBannerProps) {
  const { renderedValue, isExiting } = useAnimatedPresence(message, 160);

  if (!renderedValue) {
    return null;
  }

  return (
    <output
      aria-live="polite"
      className="pointer-events-none fixed bottom-16 left-1/2 z-50 -translate-x-1/2 lg:bottom-6"
    >
      <div
        className={`inline-flex items-center gap-2 rounded-[12px] bg-ink px-4 py-2.5 text-[13px] font-semibold text-canvas shadow-[var(--theme-shadow-floating)] whitespace-nowrap ${
          isExiting ? "animate-fade-out-down" : "animate-fade-in-up"
        }`}
      >
        <Check className="h-4 w-4 shrink-0 text-saffron" strokeWidth={1.75} />
        <span>{renderedValue}</span>
      </div>
    </output>
  );
}
