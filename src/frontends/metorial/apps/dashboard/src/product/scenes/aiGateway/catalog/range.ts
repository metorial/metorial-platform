import { useMemo } from 'react';

let minuteMs = 60_000;

let dayMs = 24 * 60 * minuteMs;

export let recentDays = 7;

export let getRecentRange = (days: number, now: number = Date.now()) => {
  let to = new Date(Math.ceil(now / minuteMs) * minuteMs);
  return { from: new Date(to.getTime() - days * dayMs), to };
};

// Rounded to the minute so every component asking for the same window shares one cached fetch.
export let useRecentRange = (days: number = recentDays) => {
  let minute = Math.ceil(Date.now() / minuteMs);
  return useMemo(() => getRecentRange(days, minute * minuteMs), [days, minute]);
};
