import { useEffect, useRef, useState, type RefObject } from "react";
import { CONTRACTS_READY, MODES, TIERS } from "../config";
import { Choice } from "../components/Choice";
import { PackCard, revealPack, type WrapState } from "../components/PackCard";
import { RipDialog } from "../components/RipDialog";
import { DaysSlider, StreakReadout } from "../components/Streak";
import { ItemThumb } from "../components/ItemArt";
import { demo, sampleItem } from "../lib/demo";
import { setPreferDemo, useIsDemo } from "../lib/mode";
import { hrefFor } from "../lib/router";
import { estimateBlock, useNow } from "../lib/time";

const SAMPLES = [
  { key: "storm", id: "0214", name: "Storm box", tier: TIERS[0], mode: MODES[0], items: ["templar-214", "templar-931", "weth"] },
  { key: "desk", id: "0088", name: "Trading desk", tier: TIERS[1], mode: MODES[1], items: ["quotron-88", "quotron-412", "usdc", "prtscn-52", "foil-3"] },
  { key: "vault", id: "1407", name: "Full slab", tier: TIERS[2], mode: MODES[2], items: ["prtscn-1407", "templar-1100", "quotron-7", "foil-9", "weth", "usdc", "templar-214"] },
].map((s) => ({ ...s, items: s.items.map(sampleItem) }));

export function Demo() {
  const isDemo = useIsDemo();
  const [key, setKey] = useState("storm");
  const [days, setDays] = useState(30);
  const [wrap, setWrap] = useState<WrapState>("sealed");
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState("");
  const bench = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const ripButton = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const now = useNow(60_000);
  const pack = SAMPLES.find((s) => s.key === key)!;
  const open = wrap === "torn" || wrap === "ripping";
  useEffect(() => () => clearTimeout(timer.current), []);

  const animate = (during: WrapState, after: WrapState, ms: number) => {
    clearTimeout(timer.current);
    setWrap(during);
    timer.current = setTimeout(() => setWrap(after), ms);
  };
  // The pressed button disappears in both cases, so move focus to what replaced it.
  const settle = (target: RefObject<HTMLElement | null>) =>
    setTimeout(() => { target.current?.focus({ preventScroll: true }); revealPack(bench.current); }, 0);
  const wrapAgain = () => { setMessage("The demo pack is wrapped again."); animate("sealing", "sealed", 1300); settle(ripButton); };
  const pick = (next: string) => { setKey(next); setMessage(""); animate("sealing", "sealed", 1300); };

  return (
    <div className="wrap view">
      <header className="view-head">
        <h1 tabIndex={-1}>Try a sample pack</h1>
        <p className="demo-note">Age it, then rip it. No wallet needed, and nothing here is on Ink.</p>
      </header>
      <div className="bench" ref={bench}>
        <div className="bench-pack">
          <PackCard tier={pack.tier} mode={pack.mode} items={pack.items} block={estimateBlock(now - days * 86_400)} tokenId={pack.id} state={wrap} interactive={!open} />
        </div>
        <div className="bench-controls stack">
          <Choice compact name="sample" legend="Sample pack" value={key} onChange={pick} options={SAMPLES.map((s) => ({ value: s.key, title: s.name }))} />
          {open ? (
            <section className="stack">
              <h2 ref={result} tabIndex={-1}>The seal is broken</h2>
              <p>These items would now be in your wallet. The token stays as a Torn-Wrapper Souvenir.</p>
              <ul className="picked">
                {pack.items.map((item) => (
                  <li key={item.key}><ItemThumb art={item.art} seed={item.key} /><span className="picked-text">{item.title}<span className="muted">{item.detail}</span></span></li>
                ))}
              </ul>
              <button type="button" className="button primary" onClick={wrapAgain}>Wrap it again</button>
            </section>
          ) : (
            <>
              <DaysSlider id="demo-days" days={days} onChange={setDays} />
              <StreakReadout tier={pack.tier} days={days} />
              <button ref={ripButton} type="button" className="button danger wide" onClick={() => setAsking(true)}>Rip the plastic</button>
            </>
          )}
          <p className="status" role="status">{message}</p>
        </div>
      </div>
      <RipDialog packId={pack.id} open={asking} onClose={() => setAsking(false)} pendingWei={null} demo
        onRip={async () => {
          animate("ripping", "torn", 1100);
          setMessage("Seal broken. The pack is now a Torn-Wrapper Souvenir.");
          settle(result);
        }} />

      <section className="section demo-more" aria-labelledby="demo-more">
        <h2 id="demo-more">Keep going in demo mode</h2>
        <p>Packs you seal in the demo appear in My packs with their own streak. They’re saved in this browser only.</p>
        <div className="actions">
          <a className="button" href={hrefFor("seal")}>Build your own pack</a>
          <button type="button" className="button" onClick={() => { demo.reset(); setMessage("Demo packs are back to the three samples."); }}>Reset demo packs</button>
          {CONTRACTS_READY && <button type="button" className="button" onClick={() => setPreferDemo(!isDemo)}>{isDemo ? "Use live packs" : "Use demo packs"}</button>}
        </div>
        {!CONTRACTS_READY && <p className="muted">Live mode turns on when all four Ink contract addresses are set.</p>}
      </section>
    </div>
  );
}
