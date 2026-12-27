import {
  type HoursSource,
  type OpeningHours,
  WEEKDAYS,
  WEEKDAY_LABELS,
  type Weekday,
} from "@/domain/entities/place.schema";
import { formatIntervalList } from "@/domain/services/hours";

interface OpeningHoursTableProps {
  openingHours: OpeningHours;
  currentDay: Weekday;
  hoursSource?: HoursSource;
  onSuggestEdit?: () => void;
}

const SOURCE_LABELS: Record<HoursSource, { label: string; tone: string }> = {
  google: { label: "Google verified", tone: "bg-tint-sage text-open" },
  community: { label: "Friend verified", tone: "bg-tint-sage text-open" },
  osm: { label: "Map hours", tone: "bg-brief text-ink-muted" },
  estimated: {
    label: "Estimated — verify",
    tone: "bg-tint-honey text-ink-muted",
  },
};

export function OpeningHoursTable({
  openingHours,
  currentDay,
  hoursSource = "osm",
  onSuggestEdit,
}: OpeningHoursTableProps) {
  const badge = SOURCE_LABELS[hoursSource];

  return (
    <section
      aria-label="Opening hours"
      className="space-y-3 rounded-[18px] border border-hairline bg-surface p-5 shadow-[0_8px_24px_rgba(80,55,20,0.06)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14px] font-extrabold text-ink">
          Opening hours (Milan)
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${badge.tone}`}
        >
          {badge.label}
        </span>
      </div>

      {hoursSource === "estimated" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-hairline bg-tint-honey px-3.5 py-2.5 text-[12.5px] text-ink-muted">
          <span>
            Hours are estimated until synced with Google Places or updated by
            you.
          </span>
          {onSuggestEdit ? (
            <button
              type="button"
              onClick={onSuggestEdit}
              className="font-bold text-restaurant underline underline-offset-4 hover:text-ink"
            >
              Update hours
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="divide-y divide-hairline overflow-hidden rounded-[12px] border border-hairline bg-surface">
        {WEEKDAYS.map((day) => {
          const isToday = day === currentDay;
          const formatted = formatIntervalList(openingHours[day]);
          return (
            <div
              key={day}
              className={`flex items-center justify-between px-3.5 py-2 text-[13px] tabular-nums ${
                isToday ? "bg-brief font-bold text-ink" : "text-ink-muted"
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    isToday ? "bg-restaurant" : "bg-transparent"
                  }`}
                />
                {WEEKDAY_LABELS[day]}
              </span>
              <span
                className={
                  formatted.length === 0 ? "font-semibold text-closed" : ""
                }
              >
                {formatted.length > 0 ? formatted.join(" · ") : "Closed"}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
