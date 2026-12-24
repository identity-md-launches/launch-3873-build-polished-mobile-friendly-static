import { useEffect, useState } from "react";

export const nowSeconds = () => Date.now() / 1000;

/** The current time in seconds, refreshed on an interval so streaks move while you watch. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(nowSeconds);
  useEffect(() => {
    const id = setInterval(() => setNow(nowSeconds()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * Demo mode makes no network requests, so it estimates the Ink block for a given time from one real
 * block (64,632,872 at 1798131283) and Ink's one-second blocks. Live mode reads the block instead.
 */
const ANCHOR = { block: 64_632_872, time: 1_798_131_283 };
export const estimateBlock = (seconds: number) => Math.max(1, Math.round(ANCHOR.block + (seconds - ANCHOR.time)));
