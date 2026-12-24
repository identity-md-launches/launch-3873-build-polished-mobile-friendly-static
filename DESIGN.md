# Shrink Wrapped design system

This describes the interface as built. Every value comes from `src/styles.css` unless another path is given.

## Overview

The audience is NFT collectors on Ink. One idea carries the site: **a glossy pack under tight plastic**. The pack card is the only rich object on any screen. Everything around it stays flat, dark and quiet.

- Every view puts a pack, or the control that changes one, near the top.
- Plastic is drawn with hard-edged highlights, never soft glows or gradient text.
- The interface is dark only.

## Colors

Hex primitives are declared first, then mapped to roles. Components use roles only.

| Role | Primitive | Hex | Use |
| --- | --- | --- | --- |
| `--bg-page` | `--obsidian-950` | `#090714` | Page, text fields |
| `--bg-surface` | `--obsidian-900` | `#120e26` | Plastic panels, dialogs |
| `--bg-control` | `--obsidian-800` | `#1b1538` | Buttons, wallet rows, row hover |
| `--bg-control-hover` | `--obsidian-700` | `#2e2555` | Control hover, selected rows |
| `--line` | `--obsidian-700` | `#2e2555` | Dividers |
| `--line-control` | `--obsidian-500` | `#75699f` | Control outlines |
| `--text` | `--mist-100` | `#f4f1ff` | Text |
| `--text-muted` | `--mist-300` | `#b9b0d6` | Supporting text |
| `--accent-solid` | `--ink-600` | `#7132f5` | The one primary action in a view |
| `--accent-solid-hover` | `--ink-500` | `#8248ff` | Its hover |
| `--link`, `--selected` | `--lavender-400` | `#a78bfa` | Links, selected outlines, current tab |
| `--seal` | `--cyan-400` | `#22d3ee` | Seal state, streak result, status messages |
| `--danger-text` | `--coral-400` | `#ff8296` | Errors, the quiet rip button |
| `--danger-solid` | `--coral-700` | `#b3203c` | The confirming rip button |
| `--danger-solid-hover` | none | `#c62a48` | Its hover |
| `--focus` | `--mist-100` | `#f4f1ff` | Focus ring |

Pack foils and item art keep their own hex values in `src/components/PackCard.tsx` (`FOIL`) and `src/components/ItemArt.tsx`. Chart lines give each tier a color: lavender for Standard, cyan for Booster, white for Slab (`LINE` in `src/components/Streak.tsx`). Contrast ratios are in `docs/VALIDATION.md`.

## Typography

Two variable families are bundled by Fontsource and imported in `src/main.tsx`.

- `--font-display`, **Oxanium**: headings, brand, large numbers and pack lettering.
- `--font-body`, **Geist**: everything else.

Weights are 400 and 600 only. There are five sizes:

| Token | Size | Use |
| --- | --- | --- |
| `--size-small` | 14px | Supporting text, labels, captions |
| `--size-body` | 16px | Body, buttons, inputs, `h3` |
| `--size-lead` | 20px | `h2` in tools, hero line on desktop, table values |
| `--size-title` | 28px | View `h1`, `h2` on the overview, calculator results |
| `--size-hero` | 40px to 72px | Overview `h1` only |

Body line height is 1.55, and headings run from 1.02 to 1.4. Only the `h1` styles tighten letter spacing. Paragraphs stop at 62 characters. Headings use `text-wrap: balance`, and paragraphs use `pretty`. Changing numbers use tabular figures through `.num`. Copy is sentence case.

## Layout

- `.wrap` centers content at 1152px with 16px side margins that respect safe areas.
- Spacing tokens `--s1` to `--s8` are 4, 8, 12, 16, 24, 32, 48 and 72px. Sections sit 72px apart.
- `.split` is the two-column section. `.stack` is a single column with 24px gaps.

| Width | What changes |
| --- | --- |
| Up to 368px | The header tightens so "Switch to Ink" or any address fits: 24px brand mark, 8px column gap, 8px wallet button padding. The button stays 44px tall |
| Under 416px | A tier's burn amount moves below its name |
| Under 640px | The tier table becomes stacked rows. Dialogs become bottom sheets |
| 640px and up | Packs show the card beside its facts. Dialogs are centered at 440px |
| 768px and up | The nav joins the header row. Below that it is a second row under the brand |
| 832px and up | Hero, `.split`, builder and demo go to two columns. The seal panel sticks beside the options |
| 960px and up | Pack facts use four columns. The calculator and security panel split |

Breakpoints are in `rem`, so a larger browser font size switches to the narrow layout sooner. On phones the builder shows the card preview above the options and the seal panel below them.

## Elevation & Depth

There are no drop shadows. Depth comes from three things:

- `.plastic`: a surface with a hard-edged diagonal highlight and inset bright edges. It has no border.
- Inset top highlights on the primary button and dialogs.
- The dialog backdrop, `rgb(5 3 13 / 0.78)`.

## Shapes

`--radius-control` is 8px for buttons, fields and rows. `--radius-panel` is 16px for plastic panels and dialogs. Item thumbnails use 6px. Zigzag crimps and the jagged tear line belong to the pack card only.

## Components

**Pack card**: `PackCard` in `src/components/PackCard.tsx`. An SVG drawn from tier, mode, items, block and token ID. `state` is one of:

| State | Look |
| --- | --- |
| `loose` | Film lies slightly off the box. Used in the builder preview |
| `sealing` | Film tightens over 1.2s while a highlight sweeps across |
| `sealed` | Tight film and the line "FACTORY SEALED · UNOPENED SINCE BLOCK #X" |
| `ripping` | Two film halves fly apart over 1.05s |
| `torn` | Halves rest askew, the window is empty, and the band reads "SEAL BROKEN" |

`interactive` tilts the card toward a mouse pointer. `decorative` hides it from screen readers when nearby text says the same. Call `revealPack(container)` before animating a card that may be off screen.

**Buttons**: `.button`, with `.primary` (one per view), `.danger` (confirms a rip), `.danger-quiet` (opens the rip dialog), `.small` and `.wide`. They are 48px tall, or 40px when small, and scale to 0.96 when pressed. Disabled buttons fade to 60%. While busy, the label says what is happening. A disabled claim button gives the reason: "Nothing to claim" for a confirmed zero, "Rewards unavailable" when the read failed.

**Choice**: `src/components/Choice.tsx`. Native radios drawn as joined rows, or as chips with `compact`. Selection shows in the radio, the fill and the outline.

**Dialog**: `src/components/Dialog.tsx`. A native `<dialog>` that closes with Escape, the backdrop or the close button, and returns focus. `busy` blocks closing during a transaction.

**Connect control**: `src/components/ConnectControl.tsx`. One control and one wallet sheet. Call `openWalletSheet()` from any view.

**Streak**: `StreakChart`, `StreakReadout` and `DaysSlider` in `src/components/Streak.tsx`.

**Item thumbnail**: `ItemThumb` in `src/components/ItemArt.tsx`. 56px, or 40px in lists.

**Other patterns**: `.facts` for label and value pairs, `.callout` for a cost or limit the user must know, `.error` beside the field that failed, `.empty` for empty and failed states, and `DemoNote` on views showing sample data.

**Motion**: control feedback takes 120ms. Under `prefers-reduced-motion`, the shrink and rip become a 200ms fade and the tilt is off. Nothing loops.

**Focus**: a 2px `--focus` ring, offset 2 to 3px. `src/main.tsx` marks keyboard use on `<html>` because Safari drops `:focus-visible` when arrow keys move between radios.

## Do's and Don'ts

- Do keep one `.primary` button per view.
- Do keep cyan for seal and streak state, and coral for errors and ripping.
- Do say beside the control when an action burns tokens or can't be undone.
- Don't put a `.plastic` panel inside another, or add a border or drop shadow to one.
- Don't add fighting imagery, audit badges or promised returns.
- Don't show a failed read as zero. Say "Unavailable", or label a total "(partial)" when only some packs answered.
- Don't show sample data without `DemoNote` or a label that says it's a sample.

To add a view: add its name to `ROUTES` in `src/lib/router.ts`, add it to `NAV` and `VIEWS` in `src/App.tsx`, then start from `<div className="wrap view">` with a `.view-head` holding an `h1` that has `tabIndex={-1}`.
