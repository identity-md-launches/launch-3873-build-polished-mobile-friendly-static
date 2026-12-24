import { STREAK, TIERS, type Tier } from "../config";
import { formatDays, formatX } from "../lib/format";
import { packWeight, streakFactor } from "../lib/streak";

const X0 = 44, X1 = 560, Y0 = 236, Y1 = 20, MAX_DAYS = 120, MAX_W = 6;
const px = (days: number) => X0 + ((X1 - X0) * days) / MAX_DAYS;
const py = (weight: number) => Y0 - ((Y0 - Y1) * weight) / MAX_W;
const LINE: Record<Tier["key"], string> = { standard: "#A78BFA", booster: "#22D3EE", slab: "#F4F1FF" };

/** Weight against days sealed. With `days`, one tier is picked out and marked. */
export function StreakChart({ tier, days }: { tier?: Tier; days?: number }) {
  const label = tier && days !== undefined
    ? `Chart: ${tier.name} reaches ${formatX(packWeight(tier.base, days))} weight after ${formatDays(days)}, and stops rising at day ${STREAK.capDays}.`
    : `Chart: weight rises in a straight line for ${STREAK.capDays} days, then stays flat. ${TIERS.map((t) => `${t.name} goes from ${formatX(t.base, 1)} to ${formatX(t.base * STREAK.maxFactor, 1)}`).join(". ")}.`;
  return (
    <svg className="chart" viewBox="0 0 640 276" role="img" aria-label={label}>
      <g stroke="#2E2555" strokeWidth="1">{[0, 2, 4, 6].map((w) => <path key={w} d={`M${X0} ${py(w)}H${X1}`} />)}</g>
      <path d={`M${px(STREAK.capDays)} ${Y1}V${Y0}`} stroke="#B9B0D6" strokeDasharray="3 5" />
      <g fontSize="15" fill="#B9B0D6">
        {[0, 2, 4, 6].map((w) => <text key={w} x={X0 - 10} y={py(w) + 5} textAnchor="end">{w}x</text>)}
        {[0, 30, 60, 90, 120].map((d) => <text key={d} x={px(d)} y={Y0 + 26} textAnchor="middle">{d === 0 ? "Day 0" : d}</text>)}
      </g>
      {TIERS.map((t) => {
        const muted = tier && t.key !== tier.key;
        return (
          <g key={t.key}>
            <path d={`M${px(0)} ${py(t.base)}L${px(STREAK.capDays)} ${py(packWeight(t.base, STREAK.capDays))}H${X1}`} fill="none" stroke={LINE[t.key]} strokeOpacity={muted ? 0.35 : 1} strokeWidth="3" strokeLinejoin="round" />
            <text x={X1 + 10} y={py(t.base * STREAK.maxFactor) + 5} fontSize="15" fontWeight={muted ? 400 : 600} fill={LINE[t.key]}>{formatX(t.base * STREAK.maxFactor, 1)}</text>
          </g>
        );
      })}
      {tier && days !== undefined && (
        <circle className="chart-dot" cx={px(Math.min(days, MAX_DAYS))} cy={py(packWeight(tier.base, days))} r="8" fill="#090714" stroke={LINE[tier.key]} strokeWidth="4" />
      )}
    </svg>
  );
}

export function StreakReadout({ tier, days }: { tier: Tier; days: number }) {
  return (
    <dl className="equation">
      <div><dt>Tier base</dt><dd>{formatX(tier.base, 1)}</dd></div>
      <div><dt><span aria-hidden="true">× </span>Streak</dt><dd>{formatX(streakFactor(days))}</dd></div>
      <div className="equation-total"><dt><span aria-hidden="true">= </span>Pack weight</dt><dd>{formatX(packWeight(tier.base, days))}</dd></div>
    </dl>
  );
}

export function DaysSlider({ days, onChange, id }: { days: number; onChange: (days: number) => void; id: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>Days sealed: <strong className="num">{days}</strong></label>
      <input id={id} type="range" min={0} max={MAX_DAYS} step={1} value={days} onChange={(e) => onChange(Number(e.target.value))} aria-valuetext={formatDays(days)} />
      <p className="muted">{days >= STREAK.capDays ? "At the cap. The streak stays at 3.00x while the pack is sealed." : `${STREAK.capDays - days} more to reach the 3.00x cap.`}</p>
    </div>
  );
}
