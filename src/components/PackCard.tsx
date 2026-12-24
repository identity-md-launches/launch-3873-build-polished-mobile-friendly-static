import { useId, type PointerEvent } from "react";
import type { Mode, Tier } from "../config";
import type { PackItem } from "../lib/items";
import { ItemArtShapes } from "./ItemArt";

/**
 * loose: film laid over the box, not tight yet (builder preview)
 * sealing / ripping: one-off animations into sealed / torn
 */
export type WrapState = "loose" | "sealing" | "sealed" | "ripping" | "torn";

interface PackCardProps {
  tier: Tier | null;
  mode: Mode | null;
  items: PackItem[];
  /** Block number, or null while it's still being read. */
  block: number | null;
  tokenId?: string;
  state?: WrapState;
  /** The highlight follows the pointer. For large packs only. */
  interactive?: boolean;
  /** Set when text beside the card already describes it. */
  decorative?: boolean;
}

/** Bring a card fully into view before it animates. Does nothing when it's already visible. */
export const revealPack = (container: HTMLElement | null) =>
  container?.querySelector(".pack-card")?.scrollIntoView({ block: "nearest" });

const W = 320;
const H = 440;
const WINDOW = { x: 30, y: 104, w: 260, h: 208 };
/** Where the film tears: a jagged line from edge to edge. */
const TEAR = "0,214 26,196 48,222 74,190 101,218 126,186 158,214 184,182 211,208 238,176 262,202 290,172 320,190";
const FILM = "M14 24 h292 a8 8 0 0 1 8 8 V408 a8 8 0 0 1 -8 8 H14 a8 8 0 0 1 -8 -8 V32 a8 8 0 0 1 8 -8Z";
const crimp = (y: number, up: boolean) => {
  let d = `M8 ${y}`;
  for (let x = 8; x < 312; x += 8) d += `l4 ${up ? -5 : 5}l4 ${up ? 5 : -5}`;
  return `${d}V${up ? y + 16 : y - 16}H8Z`;
};

const FOIL: Record<string, [string, string, string]> = {
  standard: ["#3A1D8F", "#7132F5", "#24115E"],
  booster: ["#123B63", "#5A2FE0", "#1C0F4A"],
  slab: ["#33276B", "#6F4FE0", "#171030"],
};

const blockText = (block: number | null) => `#${block === null ? "…" : block.toLocaleString("en-US")}`;
const sealLine = (block: number | null, torn: boolean) =>
  torn ? `SEAL BROKEN · SEALED AT BLOCK ${blockText(block)}` : `FACTORY SEALED · UNOPENED SINCE BLOCK ${blockText(block)}`;

export function describePack({ tier, mode, items, block, tokenId, state }: PackCardProps): string {
  const name = tokenId ? `Pack #${tokenId}` : "Pack preview";
  if (state === "torn" || state === "ripping") return `${name}: Torn-Wrapper Souvenir, seal broken.`;
  const shown = mode?.key === "blind" ? "contents hidden" : mode?.key === "light" ? `${items.length} hidden items`
    : items.length ? items.map((i) => i.title).join(", ") : "no items shown";
  const tierText = [tier?.name, mode?.name].filter(Boolean).join(", ");
  return `${name}. ${tierText ? `${tierText}. ` : ""}${state === "loose" ? "Not sealed yet" : `Sealed since block ${block?.toLocaleString("en-US") ?? "unknown"}`}. ${shown}.`;
}

function Contents({ items, mode, loose }: { items: PackItem[]; mode: Mode | null; loose: boolean }) {
  const { x, y, w, h } = WINDOW;
  if (mode?.key === "blind" || mode === null) {
    return (
      <g transform={`translate(${x + w / 2} ${y + h / 2})`}>
        <path d="M0-74 64-37V37L0 74-64 37V-37Z" fill="#7132F5" opacity=".5" />
        <path d="M0-74 64-37 0 0-64-37Z" fill="#A78BFA" opacity=".7" />
        <path d="M0 0V74L-64 37V-37Z" fill="#090714" opacity=".5" />
        <path d="M-22-50 42-13V8L-22-29Z" fill="#22D3EE" opacity=".75" />
      </g>
    );
  }
  if (items.length === 0) {
    return <text x={x + w / 2} y={y + h / 2 + 5} textAnchor="middle" fontSize="15" fill="#B9B0D6">{loose ? "Items appear here" : mode.key === "transparent" ? "Contents listed on Ink" : "Items hidden"}</text>;
  }
  const n = items.length;
  const cols = n === 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const gap = 10;
  const size = Math.min((w - 24 - gap * (cols - 1)) / cols, (h - 24 - gap * (rows - 1)) / rows);
  const top = y + (h - (rows * size + gap * (rows - 1))) / 2;
  return items.map((item, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const left = x + (w - (inRow * size + gap * (inRow - 1))) / 2;
    return (
      <g key={item.key} transform={`translate(${left + (i % cols) * (size + gap)} ${top + row * (size + gap)}) scale(${size / 64})`}>
        {mode.key === "light" ? (
          <>
            <rect width="64" height="64" rx="4" fill="#191038" />
            <path d="M0 48 48 0H64L0 64Z" fill="#A78BFA" opacity=".16" />
            <text x="32" y="43" textAnchor="middle" fontSize="32" fontWeight="600" fill="#A78BFA">?</text>
          </>
        ) : (
          <><ItemArtShapes art={item.art} seed={item.key} /><path d="M.5.5h63v63H.5z" fill="none" stroke="#fff" strokeOpacity=".18" /></>
        )}
      </g>
    );
  });
}

export function PackCard(props: PackCardProps) {
  const { tier, mode, items, block, tokenId, state = "sealed", interactive, decorative } = props;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (name: string) => `${name}-${uid}`;
  const url = (name: string) => `url(#${id(name)})`;
  const [c1, c2, c3] = FOIL[tier?.key ?? "standard"];
  const torn = state === "torn" || state === "ripping";

  const follow = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", ((e.clientX - box.left) / box.width - 0.5).toFixed(3));
    e.currentTarget.style.setProperty("--py", ((e.clientY - box.top) / box.height - 0.5).toFixed(3));
  };
  const rest = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.style.removeProperty("--px");
    e.currentTarget.style.removeProperty("--py");
  };

  /** Film, crimps, wrinkles, highlights and seal band. Drawn twice when torn: once per half. */
  const film = (
    <>
      <path d={FILM} fill="#DCD3FF" fillOpacity=".1" stroke="#fff" strokeOpacity=".32" />
      <path d={crimp(24, true)} fill={url("crimp")} />
      <path d={crimp(416, false)} fill={url("crimp")} />
      <path d="M8 27H312M8 413H312" stroke="#fff" strokeOpacity=".55" strokeWidth="1" />
      {/* seal band */}
      <path d="M6 330H314V362H6Z" fill="#090714" opacity=".88" />
      <path d="M6 330.5H314M6 361.5H314" stroke="#22D3EE" strokeOpacity=".9" />
      <text x="160" y="350.5" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#C9F6FF" textLength="288" lengthAdjust="spacingAndGlyphs">{sealLine(block, torn)}</text>
      {/* wrinkles pulled toward the corners */}
      <g fill="none" stroke="#fff" strokeLinecap="round">
        <path d="M10 60C28 52 40 40 46 28M10 88C40 74 58 52 66 28M310 74c-20-8-38-26-46-46M310 48c-10-4-18-12-22-20" strokeOpacity=".34" strokeWidth="1.4" />
        <path d="M10 372c20 6 36 22 44 40M10 392c12 4 20 12 24 20M310 366c-26 8-46 26-54 46M310 390c-12 4-22 12-26 22" strokeOpacity=".3" strokeWidth="1.4" />
        <path d="M10 66c20-8 34-20 42-38M310 380c-20 6-34 18-42 32" strokeOpacity=".7" strokeWidth=".7" />
      </g>
      {/* crisp specular highlights */}
      <g clipPath={url("film")}><g className="glare">
        <path d="M34 26H112L18 236V62Z" fill={url("glare")} />
        <path d="M112 26 18 236" stroke="#fff" strokeOpacity=".75" strokeWidth="1.2" />
        <path d="M128 26H146L18 312V272Z" fill="#fff" opacity=".2" />
        <path d="M306 188V330L232 414H196Z" fill={url("glare2")} />
        <path d="M306 188 196 414" stroke="#fff" strokeOpacity=".5" />
      </g></g>
      <path d="M15 44C12 120 12 300 15 396" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M306 60C309 150 308 260 306 330" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M24 34H120" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" />
    </>
  );

  return (
    <svg
      className={`pack-card is-${state}${interactive ? " is-interactive" : ""}`}
      viewBox={`0 0 ${W} ${H}`}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : describePack({ ...props, state })}
      aria-hidden={decorative || undefined}
      focusable="false"
      onPointerMove={interactive ? follow : undefined}
      onPointerLeave={interactive ? rest : undefined}
    >
      <defs>
        <linearGradient id={id("foil")} x1="0" y1="0" x2="1" y2="1"><stop stopColor={c1} /><stop offset=".48" stopColor={c2} /><stop offset="1" stopColor={c3} /></linearGradient>
        <linearGradient id={id("crimp")} x1="0" y1="0" x2="8" y2="0" gradientUnits="userSpaceOnUse" spreadMethod="repeat"><stop stopColor="#fff" stopOpacity=".5" /><stop offset=".5" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#fff" stopOpacity=".34" /></linearGradient>
        <linearGradient id={id("glare")} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" stopOpacity=".5" /><stop offset=".55" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id={id("glare2")} x1="1" y1="0" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".07" /><stop offset="1" stopColor="#fff" stopOpacity=".3" /></linearGradient>
        <clipPath id={id("film")}><path d={FILM} /></clipPath>
        <clipPath id={id("upper")}><polygon points={`0,0 ${TEAR} 320,0`} /></clipPath>
        <clipPath id={id("lower")}><polygon points={`0,440 ${TEAR} 320,440`} /></clipPath>
      </defs>

      <g className="pack-box">
        <rect x="16" y="32" width="288" height="376" rx="12" fill={url("foil")} />
        {tier?.key === "slab" && <rect x="20" y="36" width="280" height="368" rx="9" fill="none" stroke="#E9E4FF" strokeOpacity=".6" strokeWidth="3" />}
        <path d="M136 48h48a7 7 0 0 1 0 14h-14a10 10 0 0 1-20 0h-14a7 7 0 0 1 0-14Z" fill="#090714" />
        <text x="32" y="90" fontSize="20" fontWeight="600" fill="#fff">{tier?.name ?? "Sealed Pack"}</text>
        {tokenId && <text x="288" y="90" textAnchor="end" fontSize="15" fontWeight="600" fill="#fff">#{tokenId}</text>}
        <rect x={WINDOW.x} y={WINDOW.y} width={WINDOW.w} height={WINDOW.h} rx="8" fill="#0D0920" />
        <g className="pack-items">
          {torn ? (
            <g textAnchor="middle" fill="#F4F1FF">
              <text x="160" y="272" fontSize="17" fontWeight="600">Torn-Wrapper Souvenir</text>
              <text x="160" y="294" fontSize="13" fill="#B9B0D6">Seal broken</text>
            </g>
          ) : <Contents items={items} mode={mode} loose={state === "loose"} />}
        </g>
        <text x="32" y="390" fontSize="13" fill="#fff">{mode?.name ?? "Sealed on Ink"}</text>
        <text x="288" y="390" textAnchor="end" fontSize="13" fill="#fff">Mint-in-Box</text>
      </g>

      {torn ? (
        <>
          <g className="film film-lower" clipPath={url("lower")}>{film}<polyline points={TEAR} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2" /></g>
          <g className="film film-upper" clipPath={url("upper")}>{film}<polyline points={TEAR} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2" /></g>
        </>
      ) : (
        <g className="film film-whole">{film}</g>
      )}
    </svg>
  );
}
