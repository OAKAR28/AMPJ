import type { MetroLine } from "@/domain/entities/place.schema";

const METRO_LINE_STYLES: Record<MetroLine, string> = {
  M1: "bg-[#C82A24] text-[#FFFFFF]",
  M2: "bg-[#4A6A46] text-[#FFFFFF]",
  M3: "bg-[#E8B84B] text-[#33261A]",
  M4: "bg-[#2C5B84] text-[#FFFFFF]",
  M5: "bg-[#756099] text-[#FFFFFF]",
};

interface MetroBadgeProps {
  line: MetroLine;
  size?: "sm" | "md";
}

export function MetroBadge({ line, size = "sm" }: MetroBadgeProps) {
  const sizeClass =
    size === "md"
      ? "px-2 py-0.5 text-[11px] leading-none"
      : "px-1.5 py-[2px] text-[10px] leading-none";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[6px] font-mono font-semibold ${sizeClass} ${METRO_LINE_STYLES[line]}`}
    >
      {line}
    </span>
  );
}
