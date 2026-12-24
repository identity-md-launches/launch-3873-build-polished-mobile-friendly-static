/**
 * Shrink Wrapped configuration. This is the only file to edit when contracts go live.
 *
 * 1. Paste the four Ink L2 mainnet addresses into CONTRACTS.
 * 2. Compare src/abis.ts with the verified contracts. The brief named the functions but not
 *    every struct or view, so the assumed parts are marked there.
 * 3. Run `npm run build` and publish dist/.
 *
 * While any address is empty the site runs in demo mode and never builds a transaction.
 */

/** Leave a value as "" until that contract is deployed. Never fill it with a stand-in address. */
export const CONTRACTS = {
  /** $SHRINK, the ERC-20 burned at each heat seal. */
  SHRINK_TOKEN: "",
  /** ShrinkSealNFT, the ERC-721 that represents a Sealed Pack or a Torn-Wrapper Souvenir. */
  SHRINK_SEAL_NFT: "",
  /** ShrinkPackVault, which holds sealed items. Functions used: sealPack and ripSeal. */
  SHRINK_PACK_VAULT: "",
  /** ShrinkStreakVault, which holds ETH rewards. Functions used: pendingRewards, sync and claim. */
  SHRINK_STREAK_VAULT: "",
} as const satisfies Record<string, string>;

/** Ink L2 mainnet. Also used for wallet_addEthereumChain when a wallet doesn't know Ink. */
export const NETWORK = {
  chainId: 57073,
  name: "Ink",
  rpcUrl: "https://rpc-gel.inkonchain.com",
  explorerUrl: "https://explorer.inkonchain.com",
  currency: { name: "Ether", symbol: "ETH", decimals: 18 },
} as const;

/** Shown to visitors inside their wallet. */
export const SITE = {
  name: "Shrink Wrapped",
  description: "Vacuum-seal Ink NFTs and tokens into one Mint-in-Box Sealed Pack NFT.",
} as const;

export const TOKEN = { symbol: "$SHRINK", decimals: 18 } as const;

/**
 * Heat-seal tiers. `id` is the uint8 passed to sealPack(tier, ...). Burn amounts are whole tokens.
 * Changing a number here changes the interface only. The contract enforces its own values.
 */
export const TIERS = [
  { id: 0, key: "standard", name: "Standard Seal", burn: 10_000, maxItems: 4, base: 1.0 },
  { id: 1, key: "booster", name: "Blind Booster", burn: 25_000, maxItems: 8, base: 1.5 },
  { id: 2, key: "slab", name: "Collector Slab", burn: 50_000, maxItems: 12, base: 2.0 },
] as const;

/** Pack modes. `id` is the uint8 passed to sealPack(..., mode, ...). */
export const MODES = [
  { id: 0, key: "transparent", name: "Transparent Slab", hint: "The card shows every item." },
  { id: 1, key: "light", name: "Light Mystery", hint: "The card shows how many items, not which ones." },
  { id: 2, key: "blind", name: "Blind Pool", hint: "The card shows only the seal." },
] as const;

/** weight = tierBase * (1 + 2 * min(daysSealed, 90) / 90). The part in brackets caps at 3.0x. */
export const STREAK = { capDays: 90, maxFactor: 3 } as const;

export type Tier = (typeof TIERS)[number];
export type Mode = (typeof MODES)[number];
export type ContractKey = keyof typeof CONTRACTS;

const isAddressShape = (value: string) => /^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0{40}$/.test(value);

/** True only when all four addresses are set. Otherwise the site runs in demo mode. */
export const CONTRACTS_READY = Object.values(CONTRACTS).every(isAddressShape);

/** Read an address for a live call. Throws when unset, so a missing address can't be sent to. */
export function contractAddress(key: ContractKey): `0x${string}` {
  const value: string = CONTRACTS[key];
  if (!isAddressShape(value)) throw new Error(`${key} is not set in src/config.ts`);
  return value as `0x${string}`;
}

export const explorerAddress = (address: string) => `${NETWORK.explorerUrl}/address/${address}`;
export const explorerTx = (hash: string) => `${NETWORK.explorerUrl}/tx/${hash}`;
