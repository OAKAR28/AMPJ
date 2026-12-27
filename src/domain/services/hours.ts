import {
  type OpeningHours,
  type TimeInterval,
  WEEKDAYS,
  type Weekday,
} from "../entities/place.schema";

export interface OpeningStatus {
  isOpen: boolean;
  statusLabel: string;
  todayIntervals: string[];
  currentDay: Weekday;
}

const MILAN_TIMEZONE = "Europe/Rome";

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: MILAN_TIMEZONE,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const SHORT_DAY_TO_WEEKDAY: Record<string, Weekday> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

interface MilanWallClock {
  weekday: Weekday;
  weekdayIndex: number;
  minutesSinceMidnight: number;
}

function parseTimeToMinutes(hhmm: string): number {
  const [hoursStr, minutesStr] = hhmm.split(":");
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  return hours * 60 + minutes;
}

function getMilanWallClock(nowUtc: Date): MilanWallClock {
  const parts = WEEKDAY_FORMATTER.formatToParts(nowUtc);
  let weekdayToken = "Mon";
  let hourValue = 0;
  let minuteValue = 0;

  for (const part of parts) {
    if (part.type === "weekday") {
      weekdayToken = part.value;
    } else if (part.type === "hour") {
      const parsed = Number(part.value);
      hourValue = parsed === 24 ? 0 : parsed;
    } else if (part.type === "minute") {
      minuteValue = Number(part.value);
    }
  }

  const weekday: Weekday = SHORT_DAY_TO_WEEKDAY[weekdayToken] ?? "mon";
  const weekdayIndex = WEEKDAYS.indexOf(weekday);

  return {
    weekday,
    weekdayIndex: weekdayIndex >= 0 ? weekdayIndex : 0,
    minutesSinceMidnight: hourValue * 60 + minuteValue,
  };
}

export function getMilanWeekday(nowUtc: Date): Weekday {
  return getMilanWallClock(nowUtc).weekday;
}

export function formatMilanTime(nowUtc: Date): string {
  const clock = getMilanWallClock(nowUtc);
  const hours = String(Math.floor(clock.minutesSinceMidnight / 60)).padStart(
    2,
    "0",
  );
  const minutes = String(clock.minutesSinceMidnight % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function sortIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
  return [...intervals].sort(
    (a, b) => parseTimeToMinutes(a.open) - parseTimeToMinutes(b.open),
  );
}

export function formatIntervalList(
  intervals: readonly TimeInterval[],
): string[] {
  if (intervals.length === 0) {
    return [];
  }
  return sortIntervals(intervals).map((slot) => `${slot.open}–${slot.close}`);
}

export function evaluateOpeningStatus(
  openingHours: OpeningHours,
  nowUtc: Date,
): OpeningStatus {
  const clock = getMilanWallClock(nowUtc);
  const todayKey = clock.weekday;
  const todaySorted = sortIntervals(openingHours[todayKey]);
  const todayIntervals = formatIntervalList(todaySorted);
  const nowMinutes = clock.minutesSinceMidnight;

  // 1. Check overnight shift carried over from previous Milan day (close < open)
  const prevDayKey = WEEKDAYS[(clock.weekdayIndex + 6) % 7] ?? "sun";
  const prevDayIntervals = sortIntervals(openingHours[prevDayKey]);
  for (const interval of prevDayIntervals) {
    const openMin = parseTimeToMinutes(interval.open);
    const closeMin = parseTimeToMinutes(interval.close);
    if (closeMin < openMin && nowMinutes < closeMin) {
      return {
        isOpen: true,
        statusLabel: `OPEN UNTIL ${interval.close}`,
        todayIntervals,
        currentDay: todayKey,
      };
    }
  }

  // 2. Check today's scheduled shifts
  for (const interval of todaySorted) {
    const openMin = parseTimeToMinutes(interval.open);
    const closeMin = parseTimeToMinutes(interval.close);

    if (openMin === closeMin) {
      return {
        isOpen: true,
        statusLabel: "OPEN 24 HOURS",
        todayIntervals,
        currentDay: todayKey,
      };
    }

    if (closeMin > openMin) {
      if (nowMinutes >= openMin && nowMinutes < closeMin) {
        return {
          isOpen: true,
          statusLabel: `OPEN UNTIL ${interval.close}`,
          todayIntervals,
          currentDay: todayKey,
        };
      }
    } else {
      // Overnight shift starting today (e.g., 18:00–01:00)
      if (nowMinutes >= openMin) {
        return {
          isOpen: true,
          statusLabel: `OPEN UNTIL ${interval.close}`,
          todayIntervals,
          currentDay: todayKey,
        };
      }
    }
  }

  // 3. Closed right now — check if another shift opens later today
  for (const interval of todaySorted) {
    const openMin = parseTimeToMinutes(interval.open);
    if (openMin > nowMinutes) {
      return {
        isOpen: false,
        statusLabel: `OPENS ${interval.open}`,
        todayIntervals,
        currentDay: todayKey,
      };
    }
  }

  // 4. Scan forward up to 7 days for the next opening shift
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidateDay = WEEKDAYS[(clock.weekdayIndex + offset) % 7];
    if (!candidateDay) {
      continue;
    }
    const candidateIntervals = sortIntervals(openingHours[candidateDay]);
    const earliest = candidateIntervals[0];
    if (earliest) {
      return {
        isOpen: false,
        statusLabel: `CLOSED · OPENS ${candidateDay.toUpperCase()} ${earliest.open}`,
        todayIntervals,
        currentDay: todayKey,
      };
    }
  }

  return {
    isOpen: false,
    statusLabel: "TEMPORARILY CLOSED",
    todayIntervals,
    currentDay: todayKey,
  };
}
