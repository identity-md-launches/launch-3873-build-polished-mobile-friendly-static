import { formatEther } from "viem";

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const formatWhole = (n: number | bigint) => whole.format(n);
export const formatX = (n: number, digits = 2) => `${n.toFixed(digits)}x`;
export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${formatWhole(n)} ${n === 1 ? one : many}`;

/** ETH with six decimals. Dust shows as "under 0.000001" so it never reads as zero. */
export function formatEth(wei: bigint): string {
  if (wei === 0n) return "0 ETH";
  if (wei < 1_000_000_000_000n) return "under 0.000001 ETH";
  const [int, frac = ""] = formatEther(wei).split(".");
  const cut = frac.slice(0, 6).replace(/0+$/, "");
  return `${cut ? `${int}.${cut}` : int} ETH`;
}

export function formatDays(days: number): string {
  if (days < 1) return "under 1 day";
  return plural(Math.floor(days), "day");
}

export const formatDate = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
