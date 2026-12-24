import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getAddress, parseEventLogs, type Hash } from "viem";
import { useConfig } from "wagmi";
import { getBalance, readContract, simulateContract, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import type { Config } from "wagmi";
import { erc1155Abi, erc20Abi, erc721Abi, packVaultAbi, sealNftAbi, streakVaultAbi } from "../abis";
import { CONTRACTS_READY, MODES, NETWORK, TIERS, TOKEN, contractAddress, type Mode, type Tier } from "../config";
import type { Pack } from "./demo";
import { commitmentFor, draftToItem, toStruct, type ItemDraft, type PackItem } from "./items";
import { load, save } from "./storage";

type Address = `0x${string}`;
const chainId = NETWORK.chainId;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Token IDs added by hand or sealed from this browser, kept per wallet. */
const trackedKey = (owner: Address) => `shrink-wrapped.tracked.${owner.toLowerCase()}`;
const tracked = (owner: Address) => load<string[]>(trackedKey(owner)) ?? [];
const track = (owner: Address, id: string) => save(trackedKey(owner), [...new Set([...tracked(owner), id])]);

async function ownedIds(config: Config, owner: Address): Promise<{ ids: string[]; complete: boolean }> {
  const address = contractAddress("SHRINK_SEAL_NFT");
  const count = Number(await readContract(config, { chainId, address, abi: sealNftAbi, functionName: "balanceOf", args: [owner] }));
  if (count === 0) return { ids: [], complete: true };
  try {
    const ids = await Promise.all(Array.from({ length: Math.min(count, 60) }, (_, i) =>
      readContract(config, { chainId, address, abi: sealNftAbi, functionName: "tokenOfOwnerByIndex", args: [owner, BigInt(i)] })));
    return { ids: ids.map(String), complete: count <= 60 };
  } catch {
    // Not Enumerable: fall back to the IDs this browser knows and re-check who owns them.
    const checks = await Promise.all(tracked(owner).map(async (id) => {
      const holder = await readContract(config, { chainId, address, abi: sealNftAbi, functionName: "ownerOf", args: [BigInt(id)] }).catch(() => null);
      return holder && same(holder, owner) ? id : null;
    }));
    const ids = checks.filter((id): id is string => id !== null);
    return { ids, complete: ids.length >= count };
  }
}

export interface LivePack extends Omit<Pack, "tier" | "mode"> {
  tier: Tier | null;
  mode: Mode | null;
}

async function readPack(config: Config, id: string): Promise<LivePack> {
  const [details, pendingWei] = await Promise.all([
    readContract(config, { chainId, address: contractAddress("SHRINK_PACK_VAULT"), abi: packVaultAbi, functionName: "packs", args: [BigInt(id)] }).catch(() => null),
    readContract(config, { chainId, address: contractAddress("SHRINK_STREAK_VAULT"), abi: streakVaultAbi, functionName: "pendingRewards", args: [BigInt(id)] }).catch(() => null),
  ]);
  return {
    id, items: [], pendingWei,
    tier: details ? TIERS.find((t) => t.id === details[0]) ?? null : null,
    mode: details ? MODES.find((m) => m.id === details[1]) ?? null : null,
    sealedAt: details ? Number(details[2]) : 0,
    sealedBlock: details ? Number(details[3]) : 0,
    ripped: details ? details[4] : false,
  };
}

export function useLivePacks(owner: Address | undefined) {
  const config = useConfig();
  return useQuery({
    queryKey: ["packs", owner],
    enabled: CONTRACTS_READY && Boolean(owner),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { ids, complete } = await ownedIds(config, owner!);
      return { packs: await Promise.all(ids.map((id) => readPack(config, id))), complete };
    },
  });
}

export function useRefreshPacks() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["packs"] });
}

/** Add a pack by token ID after checking this wallet owns it. */
export async function trackPack(config: Config, owner: Address, id: string): Promise<void> {
  const holder = await readContract(config, { chainId, address: contractAddress("SHRINK_SEAL_NFT"), abi: sealNftAbi, functionName: "ownerOf", args: [BigInt(id)] })
    .catch(() => { throw new Error(`No pack has token ID ${id}. Check the number and try again.`); });
  if (!same(holder, owner)) throw new Error(`Another wallet owns pack #${id}. Connect that wallet to manage it.`);
  track(owner, id);
}

/** Look up a drafted item on Ink and check that this wallet can put it in a pack. */
export async function lookUpItem(config: Config, owner: Address, draft: ItemDraft): Promise<PackItem> {
  const address = getAddress(draft.address.trim());
  if (draft.kind === "erc20") {
    const [decimals, symbol, balance] = await Promise.all([
      readContract(config, { chainId, address, abi: erc20Abi, functionName: "decimals" }),
      readContract(config, { chainId, address, abi: erc20Abi, functionName: "symbol" }).catch(() => undefined),
      readContract(config, { chainId, address, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
    ]).catch(() => { throw new Error("No ERC-20 token answers at that address on Ink. Check the address."); });
    const item = draftToItem(draft, { name: symbol, decimals });
    if (item.amount === 0n) throw new Error(`This token has ${decimals} decimals. Enter a larger amount.`);
    if (balance < item.amount) throw new Error("This wallet holds less than that amount. Enter a smaller amount.");
    return item;
  }
  const id = BigInt(draft.id.trim());
  if (draft.kind === "erc1155") {
    const balance = await readContract(config, { chainId, address, abi: erc1155Abi, functionName: "balanceOf", args: [owner, id] })
      .catch(() => { throw new Error("No ERC-1155 contract answers at that address on Ink. Check the address and type."); });
    if (balance < BigInt(draft.amount.trim())) throw new Error(`This wallet holds ${balance} of that token. Enter ${balance === 0n ? "a token you own" : "a smaller amount"}.`);
    return draftToItem(draft);
  }
  const [holder, name] = await Promise.all([
    readContract(config, { chainId, address, abi: erc721Abi, functionName: "ownerOf", args: [id] }),
    readContract(config, { chainId, address, abi: erc721Abi, functionName: "name" }).catch(() => undefined),
  ]).catch(() => { throw new Error("No ERC-721 token has that address and ID on Ink. Check both."); });
  if (!same(holder, owner)) throw new Error("Another wallet owns that NFT. Add one that this wallet owns.");
  return draftToItem(draft, { name });
}

/** Send a prepared request, then wait for its receipt. A reverted transaction throws. */
async function confirm(config: Config, hash: Hash) {
  const receipt = await waitForTransactionReceipt(config, { chainId, hash });
  if (receipt.status !== "success") throw new Error("The transaction reverted on Ink. Your items did not move.");
  return receipt;
}

export interface SealReceipt {
  app: "shrink-wrapped";
  chainId: number;
  tier: number;
  mode: number;
  items: ReturnType<typeof toStruct>[];
  salt: `0x${string}`;
  commitment: `0x${string}`;
  tokenId?: string;
  transaction?: Hash;
}

export interface SealRequest { owner: Address; tier: Tier; mode: Mode; items: PackItem[]; salt: `0x${string}` }

/**
 * Approve exactly what the pack needs, then call sealPack(tier, mode, items, commitment).
 * Approvals already in place are skipped, so a retry picks up where it stopped.
 */
export async function sealLive(config: Config, request: SealRequest, onStep: (text: string) => void): Promise<SealReceipt> {
  const { owner, tier, mode, items, salt } = request;
  const vault = contractAddress("SHRINK_PACK_VAULT");
  const shrink = contractAddress("SHRINK_TOKEN");
  const burn = BigInt(tier.burn) * 10n ** BigInt(TOKEN.decimals);

  onStep("Checking balances");
  // One allowance per ERC-20. If $SHRINK is also in the pack, its burn and deposit add up.
  const needs = new Map<Address, bigint>([[getAddress(shrink), burn]]);
  for (const item of items) {
    if (item.kind === "erc20") needs.set(getAddress(item.address), (needs.get(getAddress(item.address)) ?? 0n) + item.amount);
  }
  const gas = await getBalance(config, { chainId, address: owner });
  if (gas.value === 0n) throw new Error("This wallet has no ETH on Ink to pay for gas. Add some and try again.");

  for (const [address, amount] of needs) {
    const label = same(address, shrink) ? TOKEN.symbol : items.find((i) => i.address && same(i.address, address))?.title ?? "token";
    const [balance, allowance] = await Promise.all([
      readContract(config, { chainId, address, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
      readContract(config, { chainId, address, abi: erc20Abi, functionName: "allowance", args: [owner, vault] }),
    ]);
    if (balance < amount) throw new Error(same(address, shrink)
      ? `This wallet needs ${tier.burn.toLocaleString("en-US")} ${TOKEN.symbol} for ${tier.name}. Add more or choose a smaller tier.`
      : `This wallet no longer holds enough for ${label}.`);
    if (allowance < amount) {
      onStep(`Approve ${label} in your wallet`);
      await confirm(config, await writeContract(config, { chainId, address, abi: erc20Abi, functionName: "approve", args: [vault, amount] }));
    }
  }
  for (const item of items) {
    if (item.kind === "erc20" || !item.address) continue;
    const address = item.address;
    if (item.kind === "erc721") {
      const [approved, all] = await Promise.all([
        readContract(config, { chainId, address, abi: erc721Abi, functionName: "getApproved", args: [item.id] }),
        readContract(config, { chainId, address, abi: erc721Abi, functionName: "isApprovedForAll", args: [owner, vault] }),
      ]);
      if (all || same(approved, vault)) continue;
      onStep(`Approve ${item.title} in your wallet`);
      await confirm(config, await writeContract(config, { chainId, address, abi: erc721Abi, functionName: "approve", args: [vault, item.id] }));
    } else {
      const all = await readContract(config, { chainId, address, abi: erc1155Abi, functionName: "isApprovedForAll", args: [owner, vault] });
      if (all) continue;
      onStep(`Approve ${item.title} in your wallet`);
      await confirm(config, await writeContract(config, { chainId, address, abi: erc1155Abi, functionName: "setApprovalForAll", args: [vault, true] }));
    }
  }

  const receipt: SealReceipt = {
    app: "shrink-wrapped", chainId, tier: tier.id, mode: mode.id, items: items.map(toStruct), salt, commitment: commitmentFor(items, salt),
  };
  // Stored before sending, so a closed tab can't lose the salt behind the commitment.
  save(`shrink-wrapped.receipt.${receipt.commitment}`, receipt);

  const { request: prepared } = await simulateContract(config, {
    chainId, account: owner, address: vault, abi: packVaultAbi, functionName: "sealPack",
    args: [tier.id, mode.id, receipt.items, receipt.commitment],
  });
  onStep("Confirm the seal in your wallet");
  const hash = await writeContract(config, prepared);
  onStep("Waiting for Ink to confirm");
  const mined = await confirm(config, hash);
  const minted = parseEventLogs({ abi: sealNftAbi, eventName: "Transfer", logs: mined.logs })
    .find((log) => same(log.address, contractAddress("SHRINK_SEAL_NFT")) && same(log.args.to, owner));
  receipt.transaction = hash;
  if (minted) {
    receipt.tokenId = String(minted.args.tokenId);
    track(owner, receipt.tokenId);
  }
  save(`shrink-wrapped.receipt.${receipt.commitment}`, receipt);
  return receipt;
}

export async function ripLive(config: Config, owner: Address, id: string): Promise<Hash> {
  const { request } = await simulateContract(config, { chainId, account: owner, address: contractAddress("SHRINK_PACK_VAULT"), abi: packVaultAbi, functionName: "ripSeal", args: [BigInt(id)] });
  const hash = await writeContract(config, request);
  await confirm(config, hash);
  return hash;
}

export async function claimLive(config: Config, owner: Address, id: string): Promise<Hash> {
  const { request } = await simulateContract(config, { chainId, account: owner, address: contractAddress("SHRINK_STREAK_VAULT"), abi: streakVaultAbi, functionName: "claim", args: [BigInt(id)] });
  const hash = await writeContract(config, request);
  await confirm(config, hash);
  return hash;
}

export async function syncLive(config: Config, owner: Address): Promise<Hash> {
  const { request } = await simulateContract(config, { chainId, account: owner, address: contractAddress("SHRINK_STREAK_VAULT"), abi: streakVaultAbi, functionName: "sync" });
  const hash = await writeContract(config, request);
  await confirm(config, hash);
  return hash;
}
