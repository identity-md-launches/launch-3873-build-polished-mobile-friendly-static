import { CONTRACTS_READY } from "../config";
import { setPreferDemo } from "../lib/mode";

/** Says plainly that nothing on this view is real, and why. */
export function DemoNote() {
  return (
    <p className="demo-note">
      <strong>Demo mode.</strong> Sample data, no wallet, no transactions.{" "}
      {CONTRACTS_READY
        ? <button type="button" className="link-button" onClick={() => setPreferDemo(false)}>Switch to live packs</button>
        : "The Ink contracts aren’t live here yet."}
    </p>
  );
}
