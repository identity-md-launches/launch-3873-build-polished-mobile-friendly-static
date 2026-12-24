# Shrink Wrapped

A static web app for Shrink Wrapped ($SHRINK) on Ink L2, chain 57073. Visitors seal ERC-721s, ERC-1155s and ERC-20s into one Mint-in-Box Sealed Pack NFT, watch its streak, claim ETH without breaking the seal, or rip the plastic.

It runs in **demo mode** until the four contract addresses are set. Demo mode uses sample data, sends no transactions and makes no network requests.

## Install, preview, rebuild

You need Node 20.19 or newer.

```sh
npm install
npm run dev        # development server
npm run build      # typecheck, then write dist/
npm run preview    # serve the built dist/
```

`dist/` is committed and ready to host. Asset URLs are relative and routes use the hash (`#/seal`, `#/packs`, `#/demo`), so it works from any subpath, IPFS gateway or ENS name with no server rules.

## Go live

Everything the team edits is in [`src/config.ts`](src/config.ts): the four addresses, Ink network settings, tiers, modes and streak cap.

1. Paste the deployed addresses into `CONTRACTS`: `SHRINK_TOKEN`, `SHRINK_SEAL_NFT`, `SHRINK_PACK_VAULT` and `SHRINK_STREAK_VAULT`. All four must be set. Until then the site stays in demo mode.
2. Compare [`src/abis.ts`](src/abis.ts) with the verified contracts. **Do this before launch**: see the assumptions below.
3. Run `npm run build`, then publish `dist/`.
4. Seal, claim and rip one low-value pack on Ink before you announce it.

### Contract assumptions to confirm

The brief names the functions but not every type. The site assumes the following.

| Assumption | Where |
| --- | --- |
| `Item` is `(uint8 kind, address token, uint256 id, uint256 amount)`, with kind 0 = ERC-721, 1 = ERC-1155, 2 = ERC-20 | `src/abis.ts`, `src/lib/items.ts` |
| Tier IDs are 0 Standard, 1 Booster, 2 Slab. Mode IDs are 0 Transparent, 1 Light, 2 Blind | `src/config.ts` |
| `commitment` is `keccak256(abi.encode(items, salt))` with a random 32-byte salt | `src/lib/items.ts` |
| `ShrinkPackVault` is the spender that burns $SHRINK and pulls in the items | `src/lib/live.ts` |
| `packs(tokenId)` returns `(tier, mode, sealedAt, sealedBlock, ripped)`. If it doesn't exist, packs still list, claim and rip, but without tier or streak details | `src/abis.ts` |
| `ShrinkSealNFT` is ERC-721 Enumerable. If not, owners add packs by token ID | `src/lib/live.ts` |
| The cap of 3.0x applies to the streak, before the tier base. A Collector Slab therefore reaches 2.0 × 3.0 = 6.0x | `src/lib/streak.ts` |
| Partial days count toward the streak | `src/lib/streak.ts` |
| Pending rewards may be lost on a rip, so the rip dialog says to claim first | `src/components/RipDialog.tsx` |

## Security note

Shrink Wrapped is non-custodial. Zero admin withdrawal functions exist, and only the current owner of a Sealed Pack NFT can ever call `ripSeal`. That is the protocol's stated design. No contract was supplied with this site, so it hasn't been checked against deployed code. The site says so while the addresses are unset, and it makes no audit claim.

- Approvals are exact. An ERC-20 is approved for the amount needed, and an ERC-721 for one token ID. ERC-1155 has no single-token approval, so the site warns that the approval covers the collection.
- Light Mystery and Blind Pool hide items on the card only. `sealPack` receives the items as public calldata, so anyone can read them on Ink. The builder tells the user this.
- The seal receipt holds the salt behind the commitment. It is saved in the browser before the transaction is sent, and can be downloaded after.

## Wallets

There is one Connect control. It lists installed wallets by name through EIP-6963 (MetaMask, Rabby, Phantom and others), then Coinbase Wallet. On a phone it links to this page inside the MetaMask, Coinbase and Phantom browsers. Rabby Mobile documents no such link, so the sheet tells people to open the page in the Rabby app. There is no relay, project ID, API key or backend.

## Checks

```sh
npm run typecheck
npm test                                   # formula, limits, validation, commitment
npx playwright install chromium webkit     # once
npm run build && npm run e2e               # demo mode, on the built export
BROWSER=webkit npm run e2e
npm run e2e:wallet                         # wallet path on a local chain; needs Foundry
BROWSER=webkit npm run e2e:wallet
```

`e2e:wallet` starts a local `anvil` with chain ID 57073 and deploys the test contracts in `tests/e2e/fixtures`. Those contracts are fixtures written for this test. They are not the Shrink Wrapped contracts.

Results on the committed build, 2026-12-24:

| Check | Result |
| --- | --- |
| Typecheck and build | Passed |
| Unit tests | 14 of 14 |
| Demo mode, Chromium | 24 of 24 |
| Demo mode, WebKit | 23 of 23 |
| Wallet path, local chain, Chromium | 15 of 15 |
| Wallet path, local chain, WebKit | 15 of 15 |

The real contracts and real wallets haven't been tested, because no deployed contracts were supplied. Full results, review findings and limitations are in [`docs/VALIDATION.md`](docs/VALIDATION.md). The design system is in [`DESIGN.md`](DESIGN.md).

## Credits

Oxanium and Geist are bundled through Fontsource under the SIL Open Font License. The MetaMask, Rabby and Phantom marks come from RainbowKit (MIT). Item artwork is drawn for this site and doesn't reproduce any collection's art.
