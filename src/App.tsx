import { useEffect, useRef } from "react";
import { ConnectControl } from "./components/ConnectControl";
import { NETWORK, SITE } from "./config";
import { hrefFor, useRoute, type Route } from "./lib/router";
import { Demo } from "./views/Demo";
import { Overview } from "./views/Overview";
import { Packs } from "./views/Packs";
import { Seal } from "./views/Seal";

const NAV: ReadonlyArray<{ route: Route; label: string; title: string }> = [
  { route: "overview", label: "Overview", title: `${SITE.name}: seal Ink NFTs in a Mint-in-Box pack` },
  { route: "seal", label: "Seal", title: `Seal a pack | ${SITE.name}` },
  { route: "packs", label: "My packs", title: `My packs | ${SITE.name}` },
  { route: "demo", label: "Demo", title: `Demo | ${SITE.name}` },
];
const VIEWS = { overview: Overview, seal: Seal, packs: Packs, demo: Demo };

function Mark() {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <rect x="4" y="3" width="24" height="26" rx="4" fill="#7132F5" />
      <path d="M4 7h24M4 25h24" stroke="#F4F1FF" strokeWidth="2" strokeDasharray="2 2" />
      <path d="M8 10h8L8 21Z" fill="#fff" opacity=".85" />
      <path d="M4 19h24v3H4z" fill="#22D3EE" />
    </svg>
  );
}

export function App() {
  const route = useRoute();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    document.title = NAV.find((n) => n.route === route)!.title;
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [route]);
  const View = VIEWS[route];
  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <header className="site-head">
        <div className="wrap site-bar">
          <a className="brand" href={hrefFor("overview")}><Mark />{SITE.name}</a>
          <nav aria-label="Main">
            {NAV.map((n) => <a key={n.route} href={hrefFor(n.route)} aria-current={n.route === route ? "page" : undefined}>{n.label}</a>)}
          </nav>
          <div className="site-wallet"><ConnectControl /></div>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1}><View /></main>
      <footer className="wrap site-foot">
        <p>Non-custodial. Zero admin withdrawal functions, and only a pack’s current owner can call <code>ripSeal</code>.</p>
        <p className="muted">Rewards aren’t guaranteed. Collections named here belong to their creators and don’t endorse this site. <a href={NETWORK.explorerUrl} target="_blank" rel="noreferrer">Open Ink Explorer</a></p>
      </footer>
    </>
  );
}
