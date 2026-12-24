import { useSyncExternalStore } from "react";
import { MODES, TIERS, type Mode, type Tier } from "../config";
import type { PackItem } from "./items";
import { daysSealed, packWeight } from "./streak";
import { load, save } from "./storage";
import { estimateBlock, nowSeconds } from "./time";

/** One pack as every view draws it, whether it came from the demo or from Ink. */
export interface Pack {
  id: string;
  tier: Tier;
  mode: Mode;
  /** Empty for live packs: the contract view this site assumes doesn't return contents. */
  items: PackItem[];
  sealedAt: number;
  sealedBlock: number;
  ripped: boolean;
  /** null while unknown, so an unread balance never shows as zero. */
  pendingWei: bigint | null;
}

const sample = (key: string, kind: PackItem["kind"], title: string, detail: string, art: PackItem["art"], amount = 1n): PackItem =>
  ({ key: `demo:${key}`, kind, address: "", id: 0n, amount, title, detail, art });

/** Sample items for demo mode. The artwork is drawn for this site. */
export const SAMPLE_ITEMS: PackItem[] = [
  sample("templar-214", "erc721", "Templars of the Storm #214", "ERC-721", "templar"),
  sample("quotron-88", "erc721", "QUOTRONS #88", "ERC-721", "quotron"),
  sample("prtscn-1407", "erc721", "PRTSCN #1407", "ERC-721", "prtscn"),
  sample("foil-3", "erc1155", "Sample foil sticker", "ERC-1155, 5 copies", "foil", 5n),
  sample("weth", "erc20", "0.05 WETH", "ERC-20", "coin"),
  sample("templar-931", "erc721", "Templars of the Storm #931", "ERC-721", "templar"),
  sample("quotron-412", "erc721", "QUOTRONS #412", "ERC-721", "quotron"),
  sample("usdc", "erc20", "25 USDC", "ERC-20", "coin"),
  sample("prtscn-52", "erc721", "PRTSCN #52", "ERC-721", "prtscn"),
  sample("foil-9", "erc1155", "Sample holo card", "ERC-1155, 2 copies", "foil", 2n),
  sample("templar-1100", "erc721", "Templars of the Storm #1100", "ERC-721", "templar"),
  sample("quotron-7", "erc721", "QUOTRONS #7", "ERC-721", "quotron"),
];
export const sampleItem = (key: string) => SAMPLE_ITEMS.find((i) => i.key === `demo:${key}`)!;

function seedPacks(): Pack[] {
  const now = nowSeconds();
  const make = (id: string, tier: number, mode: number, days: number, keys: string[], pending: bigint): Pack => {
    const sealedAt = Math.floor(now - days * 86_400);
    return { id, tier: TIERS[tier], mode: MODES[mode], items: keys.map(sampleItem), sealedAt, sealedBlock: estimateBlock(sealedAt), ripped: false, pendingWei: pending };
  };
  return [
    make("1042", 2, 0, 47.3, ["templar-214", "quotron-88", "prtscn-1407", "foil-3", "weth", "templar-931"], 8_412_000_000_000_000n),
    make("0871", 1, 1, 96.1, ["quotron-412", "prtscn-52", "usdc"], 12_950_000_000_000_000n),
    make("1190", 0, 2, 6.4, ["templar-1100", "foil-9"], 734_000_000_000_000n),
  ];
}

interface Stored { id: string; tier: number; mode: number; items: string[]; custom: PackItem[]; sealedAt: number; sealedBlock: number; ripped: boolean; pendingWei: string }
const KEY = "shrink-wrapped.demo.v1";

function restore(): Pack[] | null {
  const stored = load<Stored[]>(KEY);
  if (!Array.isArray(stored) || stored.length === 0) return null;
  try {
    return stored.map((p) => {
      const known = p.items.map((k) => SAMPLE_ITEMS.find((i) => i.key === k)).filter((i): i is PackItem => Boolean(i));
      const custom = p.custom.map((i) => ({ ...i, id: BigInt(i.id), amount: BigInt(i.amount) }));
      if (!TIERS[p.tier] || !MODES[p.mode]) throw new Error("unknown tier or mode");
      return { ...p, tier: TIERS[p.tier], mode: MODES[p.mode], items: [...known, ...custom], pendingWei: BigInt(p.pendingWei) };
    });
  } catch {
    return null;
  }
}

let packs: Pack[] = restore() ?? seedPacks();
const listeners = new Set<() => void>();
function commit(next: Pack[]) {
  packs = next;
  save(KEY, packs.map((p) => ({
    id: p.id, tier: p.tier.id, mode: p.mode.id, sealedAt: p.sealedAt, sealedBlock: p.sealedBlock, ripped: p.ripped,
    items: p.items.filter((i) => i.key.startsWith("demo:")).map((i) => i.key),
    custom: p.items.filter((i) => !i.key.startsWith("demo:")),
    pendingWei: (p.pendingWei ?? 0n).toString(),
  })));
  listeners.forEach((l) => l());
}

/** Each demo sync adds this much sample ETH, split between sealed packs by weight. */
export const DEMO_SYNC_WEI = 10_000_000_000_000_000n;

export const demo = {
  seal(tier: Tier, mode: Mode, items: PackItem[]): Pack {
    const now = Math.floor(nowSeconds());
    const id = String(Math.max(1200, ...packs.map((p) => Number(p.id))) + 1);
    const pack: Pack = { id, tier, mode, items, sealedAt: now, sealedBlock: estimateBlock(now), ripped: false, pendingWei: 0n };
    commit([pack, ...packs]);
    return pack;
  },
  sync() {
    const now = nowSeconds();
    const weights = packs.map((p) => (p.ripped ? 0 : Math.round(packWeight(p.tier.base, daysSealed(p.sealedAt, now)) * 1e6)));
    const total = weights.reduce((a, b) => a + b, 0);
    if (total === 0) return;
    commit(packs.map((p, i) => ({ ...p, pendingWei: (p.pendingWei ?? 0n) + (DEMO_SYNC_WEI * BigInt(weights[i])) / BigInt(total) })));
  },
  claim: (id: string) => commit(packs.map((p) => (p.id === id ? { ...p, pendingWei: 0n } : p))),
  rip: (id: string) => commit(packs.map((p) => (p.id === id ? { ...p, ripped: true, pendingWei: 0n } : p))),
  reset: () => commit(seedPacks()),
};

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const useDemoPacks = () => useSyncExternalStore(subscribe, () => packs);
