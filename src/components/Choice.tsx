import type { ReactNode } from "react";

interface ChoiceProps<T extends string> {
  name: string;
  legend: ReactNode;
  /** Keep the legend for screen readers when a heading beside it already says the same. */
  hideLegend?: boolean;
  value: T;
  options: ReadonlyArray<{ value: T; title: string; detail?: ReactNode; aside?: ReactNode }>;
  onChange: (value: T) => void;
  compact?: boolean;
}

/** Native radio group drawn as rows, or as a compact segmented row. */
export function Choice<T extends string>({ name, legend, hideLegend, value, options, onChange, compact }: ChoiceProps<T>) {
  return (
    <fieldset className={`choice${compact ? " choice-compact" : ""}`}>
      <legend className={hideLegend ? "sr-only" : undefined}>{legend}</legend>
      <div className="choice-options">
        {options.map((o) => (
          <label key={o.value} className="choice-option">
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span className="choice-text"><strong>{o.title}</strong>{o.detail && <span className="muted">{o.detail}</span>}</span>
            {o.aside && <span className="choice-aside num">{o.aside}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
