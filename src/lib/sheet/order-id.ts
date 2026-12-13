/**
 * Order IDs ("HM-2026-0142"): the next number after the highest one already in the sheet
 * for that year. Numbers start again at 0001 each year.
 */

const ORDER_ID = /^HM-(\d{4})-(\d+)$/;

export function nextOrderId(existingIds: string[], year: number): string {
  let highest = 0;
  for (const id of existingIds) {
    const m = ORDER_ID.exec(id.trim());
    if (m && Number(m[1]) === year) highest = Math.max(highest, Number(m[2]));
  }
  return `HM-${year}-${String(highest + 1).padStart(4, "0")}`;
}

/** The year in the UK right now (Order IDs follow the UK calendar). */
export function ukYear(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric" }).format(now));
}
