import { useEffect, useRef, useState, type FormEvent } from "react";
import { useConfig } from "wagmi";
import { NETWORK, TIERS, contractAddress, explorerAddress } from "../config";
import { Choice } from "../components/Choice";
import { openWalletSheet, useSwitchToInk, useWallet } from "../components/ConnectControl";
import { DemoNote } from "../components/DemoNote";
import { PackCard, revealPack, type WrapState } from "../components/PackCard";
import { RipDialog } from "../components/RipDialog";
import { DaysSlider, StreakChart, StreakReadout } from "../components/Streak";
import { DEMO_SYNC_WEI, demo, useDemoPacks } from "../lib/demo";
import { explainError } from "../lib/errors";
import { formatDate, formatDays, formatEth, formatWhole, formatX, plural } from "../lib/format";
import { claimLive, ripLive, syncLive, trackPack, useLivePacks, useRefreshPacks, type LivePack } from "../lib/live";
import { useIsDemo } from "../lib/mode";
import { hrefFor } from "../lib/router";
import { daysSealed, packWeight, streakFactor } from "../lib/streak";
import { useNow } from "../lib/time";

const RIP_MS = 1100;

interface Actions {
  claim: (id: string) => Promise<void>;
  rip: (id: string) => Promise<void>;
}

function PackRow({ pack, now, demoMode, locked, actions, say }: { pack: LivePack; now: number; demoMode: boolean; locked: boolean; actions: Actions; say: (text: string) => void }) {
  const [asking, setAsking] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState("");
  const [ripping, setRipping] = useState(false);
  const row = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const known = pack.sealedAt > 0;
  const days = known ? daysSealed(pack.sealedAt, now) : 0;
  const state: WrapState = ripping ? "ripping" : pack.ripped ? "torn" : "sealed";
  const open = pack.ripped || ripping;
  const claimable = pack.pendingWei !== null && pack.pendingWei > 0n;

  const claim = async () => {
    setClaiming(true);
    setError("");
    try {
      const amount = pack.pendingWei ?? 0n;
      await actions.claim(pack.id);
      say(`Claimed ${formatEth(amount)} from pack #${pack.id}. The seal is still intact.`);
    } catch (e) {
      setError(explainError(e));
    } finally {
      setClaiming(false);
    }
  };
  const rip = async () => {
    try {
      await actions.rip(pack.id);
    } catch (e) {
      throw new Error(explainError(e));
    }
    setRipping(true);
    timer.current = setTimeout(() => setRipping(false), RIP_MS);
    say(`Pack #${pack.id} is open. It is now a Torn-Wrapper Souvenir.`);
    setTimeout(() => { title.current?.focus({ preventScroll: true }); revealPack(row.current); }, 0);
  };

  return (
    <article ref={row} className="pack-row" aria-labelledby={`pack-${pack.id}`}>
      <PackCard tier={pack.tier} mode={pack.mode} items={pack.items} block={known ? pack.sealedBlock : null} tokenId={pack.id} state={state} decorative />
      <div className="pack-info">
        <h2 id={`pack-${pack.id}`} ref={title} tabIndex={-1}>{open ? `Souvenir #${pack.id}` : `Pack #${pack.id}`}</h2>
        <p className="muted">{open
          ? "Torn-Wrapper Souvenir. The seal is broken."
          : known ? `${pack.tier?.name ?? "Unknown tier"}, ${pack.mode?.name ?? "unknown mode"}. Unopened since block #${formatWhole(pack.sealedBlock)}.`
          : "Seal details couldn’t be read from the vault. Claim and rip still work."}</p>
        {!open && (
          <dl className="facts">
            {known && pack.tier && (
              <>
                <div><dt>Sealed</dt><dd className="num">{formatDays(days)}<span className="muted">since {formatDate(pack.sealedAt)}</span></dd></div>
                <div><dt>Streak</dt><dd className="num">{formatX(streakFactor(days), 4)}<span className="muted">{days >= 90 ? "at the 3.0x cap" : `${plural(Math.ceil(90 - days), "day")} to cap`}</span></dd></div>
                <div><dt>Weight</dt><dd className="num">{formatX(packWeight(pack.tier.base, days))}<span className="muted">{formatX(pack.tier.base, 1)} base</span></dd></div>
              </>
            )}
            <div><dt>Pending rewards</dt><dd className="num">{pack.pendingWei === null ? "Unavailable" : formatEth(pack.pendingWei)}<span className="muted">claiming keeps the seal</span></dd></div>
          </dl>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {!open && (
          <div className="actions">
            <button type="button" className="button" onClick={claim} disabled={claiming || locked || !claimable}>{claiming ? "Claiming" : claimable ? "Claim ETH" : pack.pendingWei === null ? "Rewards unavailable" : "Nothing to claim"}</button>
            <button type="button" className="button danger-quiet" onClick={() => setAsking(true)} disabled={locked}>Rip the plastic</button>
          </div>
        )}
      </div>
      <RipDialog packId={pack.id} open={asking} onClose={() => setAsking(false)} pendingWei={pack.pendingWei} demo={demoMode} onRip={rip} />
    </article>
  );
}

function PackList({ packs, demoMode, locked = false, actions, sync }: { packs: LivePack[]; demoMode: boolean; locked?: boolean; actions: Actions; sync: () => Promise<void> }) {
  const now = useNow(1000);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const sealed = packs.filter((p) => !p.ripped);
  const pending = sealed.reduce((sum, p) => sum + (p.pendingWei ?? 0n), 0n);
  const weight = sealed.reduce((sum, p) => sum + (p.tier && p.sealedAt ? packWeight(p.tier.base, daysSealed(p.sealedAt, now)) : 0), 0);
  const unread = sealed.some((p) => p.pendingWei === null);
  const readable = sealed.some((p) => p.pendingWei !== null);

  const runSync = async () => {
    setSyncing(true);
    setError("");
    try {
      await sync();
      setMessage(demoMode ? `Synced. ${formatEth(DEMO_SYNC_WEI)} of sample ETH was split by weight.` : "Synced. Pending rewards are up to date.");
    } catch (e) {
      setError(explainError(e));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <>
      <div className="summary">
        <dl className="facts">
          <div><dt>Sealed</dt><dd className="num">{formatWhole(sealed.length)}</dd></div>
          <div><dt>Total weight</dt><dd className="num">{formatX(weight)}</dd></div>
          <div><dt>{unread && readable ? "Pending (partial)" : "Pending"}</dt><dd className="num">{unread && !readable ? "Unavailable" : formatEth(pending)}</dd></div>
        </dl>
        <button type="button" className="button" onClick={runSync} disabled={syncing || locked}>{syncing ? "Syncing" : "Sync rewards"}</button>
        <p className="muted">{demoMode ? "Sync adds sample ETH and splits it by weight." : "Sync updates the vault’s reward totals. It costs gas and works for every pack at once."}</p>
      </div>
      <p className="status" role="status">{message}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="pack-list">
        {packs.map((p) => <PackRow key={p.id} pack={p} now={now} demoMode={demoMode} locked={locked} actions={actions} say={setMessage} />)}
      </div>
    </>
  );
}

function DemoPacks() {
  const packs = useDemoPacks();
  return (
    <PackList demoMode packs={packs}
      actions={{ claim: async (id) => demo.claim(id), rip: async (id) => demo.rip(id) }}
      sync={async () => demo.sync()} />
  );
}

function FindPack({ owner }: { owner: `0x${string}` }) {
  const config = useConfig();
  const refresh = useRefreshPacks();
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^\d{1,77}$/.test(id.trim())) { setError("Enter the pack’s token ID as a whole number."); input.current?.focus(); return; }
    setBusy(true);
    try { await trackPack(config, owner, id.trim()); setId(""); await refresh(); } catch (e) { setError(explainError(e)); } finally { setBusy(false); }
  };
  return (
    <form className="find-pack" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="find-id">Missing a pack? Add it by token ID</label>
        <input ref={input} id="find-id" name="find-id" type="text" inputMode="numeric" autoComplete="off" placeholder="1042" value={id} onChange={(e) => setId(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "find-error" : undefined} />
        {error && <p className="error" id="find-error">{error}</p>}
      </div>
      <button type="submit" className="button" disabled={busy}>{busy ? "Checking" : "Add pack"}</button>
    </form>
  );
}

function LivePacks() {
  const config = useConfig();
  const { address, isConnected, wrongChain } = useWallet();
  const { switchToInk, isPending: switching } = useSwitchToInk();
  const refresh = useRefreshPacks();
  const query = useLivePacks(address);

  if (!isConnected || !address) {
    return (
      <div className="empty plastic">
        <h2>Connect to see your packs</h2>
        <p>Your Sealed Packs, streaks and pending ETH show up here.</p>
        <button type="button" className="button primary" onClick={openWalletSheet}>Connect wallet</button>
      </div>
    );
  }
  if (query.isPending) return <p role="status" className="empty plastic">Reading your packs from {NETWORK.name}.</p>;
  if (query.isError) {
    return (
      <div className="empty plastic" role="alert">
        <h2>Unable to read your packs</h2>
        <p>{NETWORK.name} didn’t answer. Your packs aren’t affected. Check your connection and try again.</p>
        <button type="button" className="button" onClick={() => query.refetch()}>Try again</button>
      </div>
    );
  }
  const { packs, complete } = query.data;
  return (
    <>
      {wrongChain && <p className="callout">Your wallet is on another network. <button type="button" className="link-button" disabled={switching} onClick={switchToInk}>Switch to {NETWORK.name}</button> to claim or rip.</p>}
      {packs.length === 0 ? (
        <div className="empty plastic">
          <h2>No packs in this wallet yet</h2>
          <p>Seal a few items and your first streak starts right away.</p>
          <a className="button primary" href={hrefFor("seal")}>Seal a pack</a>
        </div>
      ) : (
        <PackList demoMode={false} locked={wrongChain} packs={packs}
          actions={{
            claim: async (id) => { await claimLive(config, address, id); await refresh(); },
            rip: async (id) => { await ripLive(config, address, id); await refresh(); },
          }}
          sync={async () => { await syncLive(config, address); await refresh(); }} />
      )}
      {!complete && <FindPack owner={address} />}
      <p className="muted"><a href={explorerAddress(contractAddress("SHRINK_SEAL_NFT"))} target="_blank" rel="noreferrer">View the ShrinkSealNFT contract on Ink Explorer</a></p>
    </>
  );
}

function Calculator() {
  const [tierKey, setTierKey] = useState<string>("booster");
  const [days, setDays] = useState(45);
  const tier = TIERS.find((t) => t.key === tierKey)!;
  return (
    <section className="calculator" aria-labelledby="calc-title">
      <h2 id="calc-title">Streak calculator</h2>
      <div className="calculator-grid">
        <div className="stack">
          <Choice compact name="calc-tier" legend="Tier" value={tierKey} onChange={setTierKey}
            options={TIERS.map((t) => ({ value: t.key as string, title: t.name }))} />
          <DaysSlider id="calc-days" days={days} onChange={setDays} />
          <StreakReadout tier={tier} days={days} />
          <p className="muted">Weight sets a pack’s share. It doesn’t predict how much ETH arrives.</p>
        </div>
        <StreakChart tier={tier} days={days} />
      </div>
    </section>
  );
}

export function Packs() {
  const isDemo = useIsDemo();
  return (
    <div className="wrap view">
      <header className="view-head">
        <h1 tabIndex={-1}>My packs</h1>
        {isDemo && <DemoNote />}
      </header>
      {isDemo ? <DemoPacks /> : <LivePacks />}
      <Calculator />
    </div>
  );
}
