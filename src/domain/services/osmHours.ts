import {
  type OpeningHours,
  type TimeInterval,
  WEEKDAYS,
} from "../entities/place.schema";

const OSM_DAY_INDEX: Record<string, number> = {
  mo: 0,
  tu: 1,
  we: 2,
  th: 3,
  fr: 4,
  sa: 5,
  su: 6,
};

function expandOsmDays(daySpec: string): number[] {
  const result = new Set<number>();
  const clean = daySpec.toLowerCase().trim();
  if (!clean || clean === "daily" || clean === "24/7") {
    return [0, 1, 2, 3, 4, 5, 6];
  }

  for (const part of clean.split(",")) {
    const token = part.trim();
    const rangeMatch = /^([a-z]{2})\s*-\s*([a-z]{2})$/.exec(token);
    if (rangeMatch?.[1] && rangeMatch[2]) {
      const start = OSM_DAY_INDEX[rangeMatch[1]];
      const end = OSM_DAY_INDEX[rangeMatch[2]];
      if (start !== undefined && end !== undefined) {
        let current = start;
        for (let guard = 0; guard < 7; guard += 1) {
          result.add(current);
          if (current === end) {
            break;
          }
          current = (current + 1) % 7;
        }
      }
      continue;
    }

    const single = OSM_DAY_INDEX[token];
    if (single !== undefined) {
      result.add(single);
    }
  }

  return Array.from(result);
}

function normalizeHhMm(raw: string): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match || !match[1] || !match[2]) {
    return null;
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours === 24 && minutes === 0) {
    hours = 0;
  }
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export interface ParsedOsmHoursResult {
  openingHours: OpeningHours;
  parsedFromOsm: boolean;
}

export function parseOsmOpeningHours(
  raw: string | undefined,
  kind: "restaurant" | "market",
): ParsedOsmHoursResult {
  const schedule: OpeningHours = {
    mon: [],
    tue: [],
    wed: [],
    thu: [],
    fri: [],
    sat: [],
    sun: [],
  };

  if (raw && raw.trim().length > 0) {
    const cleaned = raw.trim();
    if (cleaned === "24/7") {
      for (const day of WEEKDAYS) {
        schedule[day] = [{ open: "00:00", close: "00:00" }];
      }
      return { openingHours: schedule, parsedFromOsm: true };
    }

    let matchedAny = false;
    const rules = cleaned
      .split(";")
      .map((rule) => rule.trim())
      .filter((rule) => rule.length > 0);

    for (const rule of rules) {
      const offMatch = /^([A-Za-z,\-\s]+?)\s+off$/i.exec(rule);
      if (offMatch?.[1]) {
        for (const dayIdx of expandOsmDays(offMatch[1])) {
          const dayKey = WEEKDAYS[dayIdx];
          if (dayKey) {
            schedule[dayKey] = [];
            matchedAny = true;
          }
        }
        continue;
      }

      const fullMatch =
        /^(?:([A-Za-z]{2}(?:[\s,\-]+[A-Za-z]{2})*)\s+)?(\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*)$/.exec(
          rule,
        );
      if (!fullMatch || !fullMatch[2]) {
        continue;
      }

      const dayIndices = fullMatch[1]
        ? expandOsmDays(fullMatch[1])
        : [0, 1, 2, 3, 4, 5, 6];
      const slots: TimeInterval[] = [];

      for (const range of fullMatch[2].split(",")) {
        const parts = range.split("-").map((segment) => segment.trim());
        const openRaw = parts[0];
        const closeRaw = parts[1];
        if (!openRaw || !closeRaw) {
          continue;
        }
        const open = normalizeHhMm(openRaw);
        const close = normalizeHhMm(closeRaw);
        if (open && close) {
          slots.push({ open, close });
        }
      }

      if (slots.length > 0 && dayIndices.length > 0) {
        for (const dayIdx of dayIndices) {
          const dayKey = WEEKDAYS[dayIdx];
          if (dayKey) {
            schedule[dayKey] = [...slots];
          }
        }
        matchedAny = true;
      }
    }

    if (matchedAny) {
      return { openingHours: schedule, parsedFromOsm: true };
    }
  }

  // Default Milanese schedule when OSM omits opening_hours
  for (const day of WEEKDAYS) {
    schedule[day] =
      kind === "market"
        ? day === "sun"
          ? [{ open: "10:00", close: "19:30" }]
          : [{ open: "09:30", close: "20:00" }]
        : [
            { open: "12:00", close: "15:00" },
            { open: "18:30", close: "23:00" },
          ];
  }

  return { openingHours: schedule, parsedFromOsm: false };
}
