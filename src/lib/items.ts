import { encodeAbiParameters, getAddress, isAddress, keccak256, parseUnits } from "viem";
import type { Tier } from "../config";

export type ItemKind = "erc721" | "erc1155" | "erc20";
export type ArtKind = "templar" | "quotron" | "prtscn" | "foil" | "coin" | "generic";

export interface PackItem {
  /** Same token, same key: used to reject duplicates. */
  key: string;
  kind: ItemKind;
  /** "" for demo samples, which have no real contract. */
  address: `0x${string}` | "";
  id: bigint;
  /** Raw units for ERC-20, copies for ERC-1155, 1 for ERC-721. */
  amount: bigint;
  title: string;
  detail: string;
  art: ArtKind;
}

/** uint8 values used in the Item struct. See the assumptions in src/abis.ts. */
export const KIND_ID: Record<ItemKind, number> = { erc721: 0, erc1155: 1, erc20: 2 };
export const KIND_LABEL: Record<ItemKind, string> = { erc721: "ERC-721", erc1155: "ERC-1155", erc20: "ERC-20" };

export interface ItemDraft {
  kind: ItemKind;
  address: string;
  id: string;
  amount: string;
}
export type DraftErrors = Partial<Record<"address" | "id" | "amount", string>>;

const wholeNumber = /^\d+$/;
const MAX_UINT256 = (1n << 256n) - 1n;

export function validateDraft(draft: ItemDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!isAddress(draft.address.trim(), { strict: false }) || /^0x0{40}$/.test(draft.address.trim())) {
    errors.address = "Enter the full contract address: 0x and 40 characters.";
  }
  if (draft.kind !== "erc20") {
    if (!wholeNumber.test(draft.id.trim())) errors.id = "Enter the token ID as a whole number.";
    else if (BigInt(draft.id.trim()) > MAX_UINT256) errors.id = "Enter a smaller token ID.";
  }
  if (draft.kind === "erc1155" && (!wholeNumber.test(draft.amount.trim()) || BigInt(draft.amount.trim()) === 0n)) {
    errors.amount = "Enter how many copies, 1 or more.";
  }
  if (draft.kind === "erc20" && !(/^\d*\.?\d+$/.test(draft.amount.trim()) && Number(draft.amount) > 0)) {
    errors.amount = "Enter an amount above 0, such as 25 or 0.5.";
  }
  return errors;
}

/** Turn a valid draft into an item. ERC-20 needs the token's decimals to get raw units. */
export function draftToItem(draft: ItemDraft, meta: { name?: string; decimals?: number } = {}): PackItem {
  const address = getAddress(draft.address.trim());
  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  const name = meta.name?.trim() || short;
  if (draft.kind === "erc20") {
    const amount = parseUnits(draft.amount.trim() as `${number}`, meta.decimals ?? 18);
    return { key: `erc20:${address}`, kind: "erc20", address, id: 0n, amount, title: `${draft.amount.trim()} ${name}`, detail: "ERC-20", art: "coin" };
  }
  const id = BigInt(draft.id.trim());
  const amount = draft.kind === "erc1155" ? BigInt(draft.amount.trim()) : 1n;
  return {
    key: `${draft.kind}:${address}:${id}`, kind: draft.kind, address, id, amount,
    title: `${name} #${id}`,
    detail: draft.kind === "erc1155" ? `ERC-1155, ${amount} ${amount === 1n ? "copy" : "copies"}` : "ERC-721",
    art: "generic",
  };
}

/** The message to show when a pack can't be sealed yet, or null when it can. */
export function packProblem(count: number, tier: Tier, roomier?: Tier): string | null {
  if (count === 0) return "Add at least one item to seal.";
  if (count > tier.maxItems) {
    const extra = count - tier.maxItems;
    const fix = `Remove ${extra} ${extra === 1 ? "item" : "items"}`;
    return `${tier.name} holds ${tier.maxItems} items. ${fix}${roomier ? ` or choose ${roomier.name}` : ""}.`;
  }
  return null;
}

export const toStruct = (item: PackItem) => ({
  kind: KIND_ID[item.kind],
  token: item.address as `0x${string}`,
  id: item.id,
  amount: item.amount,
});

const ITEM_TUPLE = [
  { type: "tuple[]", components: [
    { name: "kind", type: "uint8" }, { name: "token", type: "address" },
    { name: "id", type: "uint256" }, { name: "amount", type: "uint256" },
  ] },
  { type: "bytes32" },
] as const;

/** commitment = keccak256(abi.encode(items, salt)). Whoever holds the salt can prove the contents. */
export function commitmentFor(items: PackItem[], salt: `0x${string}`): `0x${string}` {
  return keccak256(encodeAbiParameters(ITEM_TUPLE, [items.map(toStruct), salt]));
}

export function newSalt(): `0x${string}` {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `0x${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
