/** Month arithmetic for the date picker. Days travel as yyyy-mm-dd in the phone's own time. */

export interface Month {
  year: number;
  /** 0 = January. */
  month: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (year: number, month: number, day: number) =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

export const toDayKey = (date: Date) => dayKey(date.getFullYear(), date.getMonth(), date.getDate());

export function monthOf(day: string): Month {
  const [year = 1970, month = 1] = day.split('-').map(Number);
  return { year, month: month - 1 };
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const date = new Date(year, month + by, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

/**
 * A month as weeks of seven, Monday first: null outside the month. Rows are explicit because
 * seven cells of a seventh each can round to more than the width and wrap.
 */
export function monthWeeks({ year, month }: Month): (number | null)[][] {
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: Math.ceil((blanks + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = week * 7 + column - blanks + 1;
      return day >= 1 && day <= days ? day : null;
    }),
  );
}
