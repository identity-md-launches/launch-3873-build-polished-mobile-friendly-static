# Validation record

Run on 2026-12-24 against the final source and the committed `dist/`. This is the builder's own report, not an audit or an independent certification.

## Scope

All four views were reviewed: Overview, Seal, My packs and Demo, plus the wallet sheet and rip dialog. The site has one dark theme and one language. Assumptions about the contracts are listed in the README.

## Results

| Check | Command | Result |
| --- | --- | --- |
| Typecheck and production build | `npm run build` | Passed. Vite notes that one viem dependency imports `node:worker_threads`, which the site never uses |
| Unit tests | `npm test` | 14 of 14 passed |
| Demo mode in Chromium | `npm run e2e` | 24 of 24 passed |
| Demo mode in WebKit (Safari's engine) | `BROWSER=webkit npm run e2e` | 23 of 23 passed. The large-text check is Chromium only |
| Wallet path on a local chain | `npm run e2e:wallet` | 15 of 15 passed in Chromium |
| Wallet path in WebKit | `BROWSER=webkit npm run e2e:wallet` | 15 of 15 passed |
| Design probe, taste@1 | `taste.mjs` on `dist/` | 16 of 16 passed. It measures the Overview page only |

The demo run serves `dist/` from a subpath. It covers navigation, tier limits, modes, the item form, sealing, sync, claim, the rip dialog, the souvenir after a reload, the calculator, focus movement, reduced motion, sideways scroll at 320, 390, 700, 832, 1024 and 1440px, and a 200% browser font size at 640px. It also confirms demo mode makes no outside requests and logs no console errors.

The wallet run uses `anvil` with chain ID 57073, a scripted EIP-6963 wallet and test contracts. It covers connecting, adding Ink, on-chain item checks, a declined request, exact approvals for all three token types, the 10,000 $SHRINK burn, the commitment, `sync()`, `claim()`, `ripSeal()` returning the items, and disconnecting. It also checks the header at seven widths from 320 to 390px, on the wrong network and with an address, using both the real label and the widest possible address. And it fails `pendingRewards` reads to check that the dashboard never shows them as zero.

The public Ink RPC was checked directly on the same day. It returned chain ID 57073, accepts batched calls and allows browser requests.

## Better Interface coverage

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Keyboard path, focus rings and focus return, accessible names, reduced motion, large text |
| Layout | Checked | Screenshots at 320, 390, 1280 and 1440px, and the scroll checks above |
| Writing | Checked | Labels, errors, empty states and irreversible actions read in source and on screen |
| Typography | Checked | Four sizes in use on a 390px Overview, two families, two weights |
| Colors | Checked | Ratios below, computed from the token pairs |
| UI | Checked | Seal and rip animations captured mid-motion in both engines. Hover styles were read in source only |

### Contrast

Text needs 4.5:1. Control outlines need 3:1.

| Pair | Ratio |
| --- | --- |
| Text on page | 17.94 |
| Muted text on page | 9.74 |
| Muted text on the brightest plastic highlight | 7.32 |
| Muted text on a selected row | 6.78 |
| Error text on the brightest plastic highlight | 6.35 |
| Link on page | 7.33 |
| Cyan on page | 11.04 |
| White on the primary button, then its hover | 6.04, 4.86 |
| White on the rip button, then its hover | 6.59, 5.49 |
| Control outline on page, then on a panel | 4.07, 3.83 |

Lettering inside the pack artwork wasn't measured. The same facts appear as text beside the card or in its accessible name.

## Findings, all fixed and rechecked

| Severity | Where | Finding | Fix |
| --- | --- | --- | --- |
| High | `src/styles.css:244` | In Safari's engine, the focus ring vanished when arrow keys moved between radios | The page tracks keyboard use and shows the ring on any focused radio row |
| High | `src/components/PackCard.tsx:27` | On phones the seal and rip animations played off screen | The card scrolls into view first |
| Medium | `src/styles.css:124` | At 390px, Connect dropped to a third header row | It now shares the first row with the brand |
| Medium | `src/styles.css:265` | At 200% text size, item labels overflowed their tiles | Tiles are sized in rem and labels wrap |
| Medium | `src/views/Demo.tsx:41` | Keyboard focus was lost after "Wrap it again" | Focus moves to the button that replaces it |
| Medium | `src/views/Seal.tsx:251` | An ERC-1155 approval covers a whole collection, and nothing said so | A notice appears when a pack holds one |
| Medium | `src/views/Seal.tsx:200` | "Mystery" and "Blind" could suggest on-chain privacy | The builder says anyone can read the items on Ink |
| Low | `src/styles.css:63` | Pack headings were as large as the page heading | Headings now step down in size |
| Low | `src/styles.css:185` | Tier columns didn't line up on phones | They use equal columns |
| Low | `src/components/PackCard.tsx:139` | The highlight sweep spilled past the film | It's clipped to the film |
| Low | `src/components/Streak.tsx:27` | Labels for unselected chart lines were too faint | Only the lines fade |

## Findings from independent review

Both were reproduced on the previous build before anything changed. The new checks failed on that source and pass now.

| Severity | Where | Finding | Fix |
| --- | --- | --- | --- |
| High | `src/styles.css:131` | At 320px a connected wallet pushed the header off screen. The page measured 333px wide with "Switch to Ink" and 340px with the reported address in Chromium, 334px and 343px in WebKit | A tighter header up to 368px (23rem). The review suggested 352px, but an address made of wide letters still needed 362px in WebKit |
| Medium | `src/views/Packs.tsx:91`, `src/views/Packs.tsx:131` | A failed reward read showed "Nothing to claim", and a partial sum looked like the full total | The button reads "Rewards unavailable" and the total reads "Pending (partial)". It stays "Unavailable" when no pack answered |
| Medium | `src/components/RipDialog.tsx:46` | The rip dialog said nothing when the reward read had failed. Found while fixing the row above | It warns that pending ETH may not be claimable after the rip |

## Limitations

- **The real contracts are untested.** None were supplied. The wallet run proves the site against its assumed interface, not the deployed code. The non-custodial statements repeat the brief.
- **No real wallet was used.** MetaMask, Rabby, Phantom and Coinbase Wallet weren't tested, on desktop or on a phone. The links that open wallet apps were checked for shape only.
- **Coinbase Smart Wallet may not support Ink.** If it can't switch, the site shows an error and points back to the wallet options.
- **No physical devices or screen readers were used.** Phone checks are emulated. Browser zoom was approximated with font size and narrow widths.
- **Wallet NFTs aren't listed automatically.** That needs an indexer, so live users add items by contract address and token ID.
- **A live card doesn't draw a pack's contents.** The assumed `packs()` view doesn't return them.
- **Demo blocks are estimates.** They come from one real Ink block and one-second block times. Live mode reads the actual block.
- **`og:image` is a relative path,** because the final address isn't known. Some apps need a full URL, so make it absolute in `index.html` once the site has a domain.

Completion: complete for the stated scope, with the limitations above.
