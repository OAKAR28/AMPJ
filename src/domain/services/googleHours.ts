import {
  type OpeningHours,
  type TimeInterval,
  WEEKDAYS,
  type Weekday,
} from "../entities/place.schema";

export interface GoogleOpeningPeriodPoint {
  day?: number;
  hour?: number;
  minute?: number;
}

export interface GoogleOpeningPeriod {
  open?: GoogleOpeningPeriodPoint;
  close?: GoogleOpeningPeriodPoint;
}

// Google Places API (New) day index: 0 = Sunday, 1 = Monday, ..., 6 = Saturday
const GOOGLE_DAY_TO_WEEKDAY: Record<number, Weekday> = {
  0: "sun",
  1: "mon",
  2: "tue",
  3: "wed",
  4: "thu",
  5: "fri",
  6: "sat",
};

function formatTwoDigits(value: number): string {
  return String(Math.max(0, Math.min(59, Math.floor(value)))).padStart(2, "0");
}

function formatGoogleTime(point: GoogleOpeningPeriodPoint): string | null {
  if (
    typeof point.hour !== "number" ||
    typeof point.minute !== "number" ||
    point.hour < 0 ||
    point.hour > 24 ||
    point.minute < 0 ||
    point.minute > 59
  ) {
    return null;
  }
  const normalizedHour =
    point.hour === 24 && point.minute === 0 ? 0 : point.hour;
  if (normalizedHour < 0 || normalizedHour > 23) {
    return null;
  }
  return `${formatTwoDigits(normalizedHour)}:${formatTwoDigits(point.minute)}`;
}

/**
 * Converts Google Places API (New) `regularOpeningHours.periods` into our
 * split-shift Europe/Rome OpeningHours schedule (mon..sun).
 * Returns null when Google provides no usable period data.
 */
export function parseGoogleOpeningPeriods(
  periods: readonly GoogleOpeningPeriod[] | undefined,
): OpeningHours | null {
  if (!periods || periods.length === 0) {
    return null;
  }

  const schedule: OpeningHours = {
    mon: [],
    tue: [],
    wed: [],
    thu: [],
    fri: [],
    sat: [],
    sun: [],
  };

  // Google represents 24/7 as a single period starting Sunday 00:00 with no close
  const onlyPeriod = periods.length === 1 ? periods[0] : undefined;
  if (
    onlyPeriod?.open &&
    onlyPeriod.close === undefined &&
    onlyPeriod.open.day === 0 &&
    onlyPeriod.open.hour === 0 &&
    onlyPeriod.open.minute === 0
  ) {
    for (const day of WEEKDAYS) {
      schedule[day] = [{ open: "00:00", close: "00:00" }];
    }
    return schedule;
  }

  let parsedCount = 0;

  for (const period of periods) {
    const openPoint = period.open;
    const closePoint = period.close;
    if (!openPoint || typeof openPoint.day !== "number") {
      continue;
    }

    const weekday = GOOGLE_DAY_TO_WEEKDAY[openPoint.day];
    if (!weekday) {
      continue;
    }

    const openStr = formatGoogleTime(openPoint);
    if (!openStr) {
      continue;
    }

    const closeStr = closePoint ? formatGoogleTime(closePoint) : "00:00";
    if (!closeStr) {
      continue;
    }

    const slot: TimeInterval = { open: openStr, close: closeStr };
    const existing = schedule[weekday];
    const duplicate = existing.some(
      (item) => item.open === slot.open && item.close === slot.close,
    );
    if (!duplicate) {
      existing.push(slot);
      parsedCount += 1;
    }
  }

  if (parsedCount === 0) {
    return null;
  }

  for (const day of WEEKDAYS) {
    schedule[day].sort((a, b) => a.open.localeCompare(b.open));
  }

  return schedule;
}
