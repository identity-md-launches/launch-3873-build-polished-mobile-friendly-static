import type { ArtKind } from "../lib/items";

/** Small varied number from an item's key, so two items of one kind don't look identical. */
const seedOf = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

const HUES = ["#7132F5", "#A78BFA", "#22D3EE", "#4C2BB8", "#5B8DEF"];

/** Sample artwork in a 64 by 64 box. Drawn for this site, not taken from any collection. */
export function ItemArtShapes({ art, seed: seedText }: { art: ArtKind; seed: string }) {
  const seed = seedOf(seedText);
  const a = HUES[seed % HUES.length];
  const b = HUES[(seed + 2) % HUES.length];
  switch (art) {
    case "templar": // a storm over a keep
      return (
        <>
          <rect width="64" height="64" fill="#1B1240" />
          <circle cx={18 + (seed % 26)} cy="19" r="11" fill={b} opacity=".55" />
          <path d="M8 30c0-6 5-9 10-8 2-6 14-8 18 0 7-2 13 2 12 8 6 0 8 8 1 8H12c-7 0-8-7-4-8Z" fill="#E9E4FF" />
          <path d="m34 38-9 13h7l-4 11 13-16h-8l5-8Z" fill="#22D3EE" />
          <path d="M0 64V53h5v-4h5v4h5v-4h5v15Zm44 0V49h5v4h5v-4h5v4h5v11Z" fill={a} />
        </>
      );
    case "quotron": // a desk terminal
      return (
        <>
          <rect width="64" height="64" fill="#0D2230" />
          <path d="M10 10h44v34H10z" fill="#D8D2F2" />
          <path d="M14 14h36v26H14z" fill="#06121A" />
          <path d={`M17 ${30 + (seed % 5)}l6-7 6 ${4 + (seed % 3)} 7-10 5 4 6-${5 + (seed % 4)}`} fill="none" stroke="#22D3EE" strokeWidth="2.5" />
          <path d="M17 36h12M33 36h6" stroke={a} strokeWidth="2.5" />
          <path d="M22 44h20l3 6H19zM8 50h48v7H8z" fill="#A79FCC" />
        </>
      );
    case "prtscn": // a captured screen
      return (
        <>
          <rect width="64" height="64" fill="#241056" />
          <rect x={13 + (seed % 5)} y="17" width="32" height="26" fill={b} />
          <circle cx={26 + (seed % 9)} cy="29" r="7" fill="#F4F1FF" />
          <path d="M13 43l12-10 8 6 9-8 9 12Z" fill={a} opacity=".9" />
          <path d="M8 18V8h10M46 8h10v10M56 46v10H46M18 56H8V46" fill="none" stroke="#F4F1FF" strokeWidth="3" />
        </>
      );
    case "foil":
      return (
        <>
          <rect width="64" height="64" fill="#2A1A66" />
          <path d="M32 7l7 15 17 2-12 12 3 17-15-8-15 8 3-17L8 24l17-2Z" fill={a} />
          <path d="M32 7v38l-15 8 3-17L8 24l17-2Z" fill="#E9E4FF" opacity=".55" />
          <path d="M32 45 44 36l12-12-17-2Z" fill="#22D3EE" opacity=".6" />
        </>
      );
    case "coin":
      return (
        <>
          <rect width="64" height="64" fill="#0F1B3D" />
          <ellipse cx="32" cy="45" rx="20" ry="8" fill="#4C2BB8" />
          <ellipse cx="32" cy="38" rx="20" ry="8" fill={a} />
          <ellipse cx="32" cy="31" rx="20" ry="8" fill="#4C2BB8" />
          <ellipse cx="32" cy="24" rx="20" ry="8" fill={b} />
          <ellipse cx="32" cy="24" rx="12" ry="4" fill="#F4F1FF" opacity=".75" />
        </>
      );
    default:
      return (
        <>
          <rect width="64" height="64" fill="#1B1240" />
          <path d="M32 8 54 20v24L32 56 10 44V20Z" fill={a} />
          <path d="M32 8 54 20 32 32 10 20Z" fill={b} />
          <path d="M32 32v24L10 44V20Z" fill="#090714" opacity=".35" />
        </>
      );
  }
}

export function ItemThumb({ art, seed }: { art: ArtKind; seed: string }) {
  return (
    <svg className="item-thumb" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <ItemArtShapes art={art} seed={seed} />
    </svg>
  );
}
