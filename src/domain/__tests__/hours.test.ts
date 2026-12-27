import { describe, expect, it } from "vitest";
import type { OpeningHours } from "../entities/place.schema";
import {
  evaluateOpeningStatus,
  formatMilanTime,
  getMilanWeekday,
} from "../services/hours";

const SPLIT_SHIFT_HOURS: OpeningHours = {
  mon: [],
  tue: [
    { open: "12:00", close: "15:00" },
    { open: "18:30", close: "23:00" },
  ],
  wed: [
    { open: "12:00", close: "15:00" },
    { open: "18:30", close: "23:00" },
  ],
  thu: [
    { open: "12:00", close: "15:00" },
    { open: "18:30", close: "23:00" },
  ],
  fri: [
    { open: "12:00", close: "15:00" },
    { open: "18:30", close: "23:30" },
  ],
  sat: [{ open: "12:00", close: "23:30" }],
  sun: [{ open: "12:00", close: "22:30" }],
};

const OVERNIGHT_IZAKAYA_HOURS: OpeningHours = {
  mon: [],
  tue: [{ open: "18:00", close: "01:00" }],
  wed: [{ open: "18:00", close: "01:00" }],
  thu: [{ open: "18:00", close: "01:00" }],
  fri: [{ open: "18:00", close: "02:00" }],
  sat: [{ open: "18:00", close: "02:00" }],
  sun: [{ open: "18:00", close: "01:00" }],
};

describe("evaluateOpeningStatus (Europe/Rome)", () => {
  it("handles split lunch/dinner shifts during winter CET (UTC+1)", () => {
    // Tuesday 2026-12-15 12:30 Europe/Rome = 11:30Z
    const lunch = evaluateOpeningStatus(
      SPLIT_SHIFT_HOURS,
      new Date("2026-12-15T11:30:00Z"),
    );
    expect(lunch.isOpen).toBe(true);
    expect(lunch.statusLabel).toBe("OPEN UNTIL 15:00");
    expect(lunch.todayIntervals).toEqual(["12:00–15:00", "18:30–23:00"]);
    expect(lunch.currentDay).toBe("tue");

    // Tuesday 2026-12-15 16:00 Europe/Rome = 15:00Z (afternoon break)
    const afternoonBreak = evaluateOpeningStatus(
      SPLIT_SHIFT_HOURS,
      new Date("2026-12-15T15:00:00Z"),
    );
    expect(afternoonBreak.isOpen).toBe(false);
    expect(afternoonBreak.statusLabel).toBe("OPENS 18:30");

    // Tuesday 2026-12-15 19:15 Europe/Rome = 18:15Z (dinner)
    const dinner = evaluateOpeningStatus(
      SPLIT_SHIFT_HOURS,
      new Date("2026-12-15T18:15:00Z"),
    );
    expect(dinner.isOpen).toBe(true);
    expect(dinner.statusLabel).toBe("OPEN UNTIL 23:00");
  });

  it("enforces exact boundary minutes [open, close)", () => {
    // Exact open minute: Tue 12:00 Europe/Rome = 11:00Z
    const exactOpen = evaluateOpeningStatus(
      SPLIT_SHIFT_HOURS,
      new Date("2026-12-15T11:00:00Z"),
    );
    expect(exactOpen.isOpen).toBe(true);
    expect(exactOpen.statusLabel).toBe("OPEN UNTIL 15:00");

    // Exact close minute: Tue 15:00 Europe/Rome = 14:00Z
    const exactClose = evaluateOpeningStatus(
      SPLIT_SHIFT_HOURS,
      new Date("2026-12-15T14:00:00Z"),
    );
    expect(exactClose.isOpen).toBe(false);
    expect(exactClose.statusLabel).toBe("OPENS 18:30");
  });

  it("respects summer CEST (UTC+2) daylight saving conversion", () => {
    // Tuesday 2026-07-14 12:05 Europe/Rome = 10:05Z (CEST = UTC+2)
    const summerLunch = evaluateOpeningStatus(
      SPLIT_SHIFT_HOURS,
      new Date("2026-07-14T10:05:00Z"),
    );
    expect(summerLunch.isOpen).toBe(true);
    expect(summerLunch.statusLabel).toBe("OPEN UNTIL 15:00");
    expect(getMilanWeekday(new Date("2026-07-14T10:05:00Z"))).toBe("tue");
    expect(formatMilanTime(new Date("2026-07-14T10:05:00Z"))).toBe("12:05");
  });

  it("evaluates overnight closing times past midnight accurately", () => {
    // Tuesday 23:30 Europe/Rome = 22:30Z -> open until 01:00
    const beforeMidnight = evaluateOpeningStatus(
      OVERNIGHT_IZAKAYA_HOURS,
      new Date("2026-12-15T22:30:00Z"),
    );
    expect(beforeMidnight.isOpen).toBe(true);
    expect(beforeMidnight.statusLabel).toBe("OPEN UNTIL 01:00");

    // Wednesday 00:30 Europe/Rome = Tue 23:30Z -> still open from Tuesday's 18:00-01:00 shift
    const afterMidnight = evaluateOpeningStatus(
      OVERNIGHT_IZAKAYA_HOURS,
      new Date("2026-12-15T23:30:00Z"),
    );
    expect(afterMidnight.isOpen).toBe(true);
    expect(afterMidnight.statusLabel).toBe("OPEN UNTIL 01:00");
    expect(afterMidnight.currentDay).toBe("wed");

    // Wednesday 01:00 Europe/Rome = Wed 00:00Z -> closed, next shift 18:00
    const exactOvernightClose = evaluateOpeningStatus(
      OVERNIGHT_IZAKAYA_HOURS,
      new Date("2026-12-16T00:00:00Z"),
    );
    expect(exactOvernightClose.isOpen).toBe(false);
    expect(exactOvernightClose.statusLabel).toBe("OPENS 18:00");
  });

  it("handles overnight shift carrying into a normally closed Monday", () => {
    // Monday 2026-12-14 00:30 Europe/Rome = Sun 2026-12-13 23:30Z
    const earlyMonday = evaluateOpeningStatus(
      OVERNIGHT_IZAKAYA_HOURS,
      new Date("2026-12-13T23:30:00Z"),
    );
    expect(earlyMonday.isOpen).toBe(true);
    expect(earlyMonday.statusLabel).toBe("OPEN UNTIL 01:00");
    expect(earlyMonday.currentDay).toBe("mon");

    // Monday 2026-12-14 01:15 Europe/Rome = Mon 00:15Z -> closed Monday, opens Tuesday 18:00
    const closedMonday = evaluateOpeningStatus(
      OVERNIGHT_IZAKAYA_HOURS,
      new Date("2026-12-14T00:15:00Z"),
    );
    expect(closedMonday.isOpen).toBe(false);
    expect(closedMonday.statusLabel).toBe("CLOSED · OPENS TUE 18:00");
  });

  it("scans forward across closed days and handles fully closed schedules", () => {
    // Monday 2026-12-14 13:00 Europe/Rome = 12:00Z
    const mondayClosed = evaluateOpeningStatus(
      SPLIT_SHIFT_HOURS,
      new Date("2026-12-14T12:00:00Z"),
    );
    expect(mondayClosed.isOpen).toBe(false);
    expect(mondayClosed.statusLabel).toBe("CLOSED · OPENS TUE 12:00");

    const allClosed: OpeningHours = {
      mon: [],
      tue: [],
      wed: [],
      thu: [],
      fri: [],
      sat: [],
      sun: [],
    };
    const closedForever = evaluateOpeningStatus(
      allClosed,
      new Date("2026-12-15T12:00:00Z"),
    );
    expect(closedForever.isOpen).toBe(false);
    expect(closedForever.statusLabel).toBe("TEMPORARILY CLOSED");
  });
});
