/**
 * True when `date` ('YYYY-MM-DD') is today somewhere in the world. The server
 * runs on UTC and Sydney is up to 11 hours ahead, so the user's date can be a
 * day either side of the server's. Anything further away is a wrong clock.
 */
export function isUsersToday(date: string, now: Date = new Date()): boolean {
  const day = 86_400_000;
  const utcToday = Date.parse(now.toISOString().slice(0, 10));
  return Math.abs(Date.parse(date) - utcToday) <= day;
}
