import { useEffect, useRef, useState, type FormEvent } from "react";
import { useBlockNumber, useConfig } from "wagmi";
import { MODES, NETWORK, TIERS, TOKEN, explorerTx } from "../config";
import { Choice } from "../components/Choice";
import { openWalletSheet, useSwitchToInk, useWallet } from "../components/ConnectControl";
import { DemoNote } from "../components/DemoNote";
import { ItemThumb } from "../components/ItemArt";
import { PackCard, revealPack, type WrapState } from "../components/PackCard";
import { SAMPLE_ITEMS, demo } from "../lib/demo";
import { explainError } from "../lib/errors";
import { formatWhole, formatX, plural } from "../lib/format";
import { KIND_LABEL, draftToItem, newSalt, packProblem, validateDraft, type DraftErrors, type ItemDraft, type ItemKind, type PackItem } from "../lib/items";
import { lookUpItem, sealLive, useRefreshPacks, type SealReceipt } from "../lib/live";
import { useIsDemo } from "../lib/mode";
import { hrefFor } from "../lib/router";
import { estimateBlock, useNow } from "../lib/time";

const EMPTY: ItemDraft = { kind: "erc721", address: "", id: "", amount: "" };
const SEAL_MS = 1300;

interface Done { id: string | null; block: number | null; receipt?: SealReceipt }

function ItemForm({ onAdd, has, demoMode }: { onAdd: (item: PackItem) => void; has: (key: string) => boolean; demoMode: boolean }) {
  const [draft, setDraft] = useState<ItemDraft>(EMPTY);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const config = useConfig();
  const { address } = useWallet();
  const set = (patch: Partial<ItemDraft>) => { setDraft((d) => ({ ...d, ...patch })); setErrors({}); setProblem(""); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateDraft(draft);
    setErrors(found);
    setProblem("");
    const first = Object.keys(found)[0];
    if (first) { form.current?.querySelector<HTMLInputElement>(`[name="item-${first}"]`)?.focus(); return; }
    if (!demoMode && !address) { openWalletSheet(); return; }
    setBusy(true);
    try {
      const item = demoMode ? draftToItem(draft) : await lookUpItem(config, address!, draft);
      if (has(item.key)) { setProblem("That token is already in the pack. Remove it first to change the amount."); return; }
      onAdd(item);
      setDraft({ ...EMPTY, kind: draft.kind });
    } catch (e) {
      setProblem(explainError(e));
    } finally {
      setBusy(false);
    }
  };

  const field = (key: "address" | "id" | "amount", label: string, props: { placeholder: string; inputMode?: "numeric" | "decimal" }) => (
    <div className={`field field-${key}`}>
      <label htmlFor={`item-${key}`}>{label}</label>
      <input id={`item-${key}`} name={`item-${key}`} type="text" autoComplete="off" spellCheck={false} {...props}
        value={draft[key]} onChange={(e) => set({ [key]: e.target.value })}
        aria-invalid={errors[key] ? true : undefined} aria-describedby={errors[key] ? `item-${key}-error` : undefined} />
      {errors[key] && <p className="error" id={`item-${key}-error`}>{errors[key]}</p>}
    </div>
  );

  return (
    <form ref={form} className="item-form" onSubmit={submit} noValidate>
      <Choice compact name="item-kind" legend="Token type" value={draft.kind} onChange={(kind: ItemKind) => set({ kind })}
        options={(Object.keys(KIND_LABEL) as ItemKind[]).map((k) => ({ value: k, title: KIND_LABEL[k] }))} />
      {field("address", "Contract address on Ink", { placeholder: "0x1234…" })}
      {draft.kind !== "erc20" && field("id", "Token ID", { placeholder: "1407", inputMode: "numeric" })}
      {draft.kind === "erc1155" && field("amount", "Copies", { placeholder: "1", inputMode: "numeric" })}
      {draft.kind === "erc20" && field("amount", "Amount", { placeholder: "25", inputMode: "decimal" })}
      {problem && <p className="error" role="alert">{problem}</p>}
      <button type="submit" className="button" disabled={busy}>{busy ? "Checking on Ink" : "Add item"}</button>
      {demoMode && <p className="muted">Demo mode checks the format only. It doesn’t look the token up.</p>}
    </form>
  );
}

export function Seal() {
  const isDemo = useIsDemo();
  const config = useConfig();
  const { address, isConnected, wrongChain } = useWallet();
  const { switchToInk, isPending: switching } = useSwitchToInk();
  const refresh = useRefreshPacks();
  const [tierKey, setTierKey] = useState<string>("standard");
  const [modeKey, setModeKey] = useState<string>("transparent");
  const [items, setItems] = useState<PackItem[]>(() => (isDemo ? SAMPLE_ITEMS.slice(0, 2) : []));
  const [wrap, setWrap] = useState<WrapState>("loose");
  const [step, setStep] = useState("");
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [salt, setSalt] = useState(newSalt);
  const itemsHeading = useRef<HTMLHeadingElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const now = useNow(1000);
  const chainBlock = useBlockNumber({ chainId: NETWORK.chainId, query: { enabled: !isDemo && !done, refetchInterval: 12_000 } });

  const tier = TIERS.find((t) => t.key === tierKey)!;
  const mode = MODES.find((m) => m.key === modeKey)!;
  const roomier = TIERS.find((t) => t.maxItems >= items.length && t.maxItems > tier.maxItems);
  const over = items.length > tier.maxItems;
  const busy = step !== "";
  const block = done ? done.block : isDemo ? estimateBlock(now) : chainBlock.data !== undefined ? Number(chainBlock.data) : null;

  useEffect(() => () => clearTimeout(timer.current), []);
  // Demo items have no contract, so they can't follow a switch to live mode, or back.
  const wasDemo = useRef(isDemo);
  useEffect(() => {
    if (wasDemo.current === isDemo) return;
    wasDemo.current = isDemo;
    setItems(isDemo ? SAMPLE_ITEMS.slice(0, 2) : []);
  }, [isDemo]);
  useEffect(() => { if (done) { doneHeading.current?.focus({ preventScroll: true }); revealPack(preview.current); } }, [done]);

  const add = (item: PackItem) => { setItems((list) => [...list, item]); setProblem(""); };
  const remove = (key: string) => { setItems((list) => list.filter((i) => i.key !== key)); setProblem(""); };
  const has = (key: string) => items.some((i) => i.key === key);

  const seal = async () => {
    const issue = packProblem(items.length, tier, roomier);
    setProblem(issue ?? "");
    if (issue) { itemsHeading.current?.focus(); return; }
    if (isDemo) {
      setStep("Sealing the demo pack");
      setWrap("sealing");
      revealPack(preview.current);
      timer.current = setTimeout(() => {
        const pack = demo.seal(tier, mode, items);
        setWrap("sealed");
        setStep("");
        setDone({ id: pack.id, block: pack.sealedBlock });
      }, SEAL_MS);
      return;
    }
    setStep("Starting");
    try {
      const receipt = await sealLive(config, { owner: address!, tier, mode, items, salt }, setStep);
      setWrap("sealing");
      setDone({ id: receipt.tokenId ?? null, block: chainBlock.data !== undefined ? Number(chainBlock.data) : null, receipt });
      void refresh();
    } catch (e) {
      setProblem(explainError(e));
    } finally {
      setStep("");
    }
  };

  const again = () => { setDone(null); setItems([]); setWrap("loose"); setSalt(newSalt()); setProblem(""); };
  const download = (receipt: SealReceipt) => {
    const text = JSON.stringify(receipt, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    link.download = `shrink-wrapped-pack-${receipt.tokenId ?? "receipt"}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return (
    <div className="wrap view">
      <header className="view-head">
        <h1 tabIndex={-1}>Seal a pack</h1>
        {isDemo && <DemoNote />}
      </header>
      <div className="builder">
        <div className="builder-preview" ref={preview}>
          <PackCard tier={tier} mode={mode} items={items.slice(0, 12)} block={block} tokenId={done?.id ?? undefined} state={wrap} />
        </div>

        {done ? (
          <section className="builder-steps plastic done" aria-labelledby="done-title">
            <h2 id="done-title" ref={doneHeading} tabIndex={-1}>{done.id ? `Pack #${done.id} is sealed` : "Your pack is sealed"}</h2>
            <p>{plural(items.length, "item")} inside. The streak starts now at {formatX(tier.base, 1)} weight and reaches {formatX(tier.base * 3, 1)} on day 90.</p>
            {done.receipt && (
              <>
                <p>Download the seal receipt. It holds the secret behind this pack’s commitment, which proves what you put in. Clearing your browser data deletes the only other copy.</p>
                <p>{done.receipt.transaction && <a href={explorerTx(done.receipt.transaction)} target="_blank" rel="noreferrer">View the seal transaction on Ink Explorer</a>}</p>
              </>
            )}
            <div className="actions">
              {done.receipt && <button type="button" className="button" onClick={() => download(done.receipt!)}>Download receipt</button>}
              <a className="button primary" href={hrefFor("packs")}>View my packs</a>
              <button type="button" className="button" onClick={again}>Seal another pack</button>
            </div>
          </section>
        ) : (
          <>
            <fieldset className="builder-steps" disabled={busy}>
              <legend className="sr-only">Pack options</legend>
              <section>
                <h2>Choose a tier</h2>
                <Choice name="tier" legend="Tier" hideLegend value={tierKey} onChange={(k) => { setTierKey(k); setProblem(""); }}
                  options={TIERS.map((t) => ({ value: t.key as string, title: t.name, detail: `Up to ${t.maxItems} items, ${formatX(t.base, 1)} base weight`, aside: `${formatWhole(t.burn)} ${TOKEN.symbol}` }))} />
              </section>
              <section>
                <h2>Choose what the card shows</h2>
                <Choice name="mode" legend="What the card shows" hideLegend value={modeKey} onChange={setModeKey}
                  options={MODES.map((m) => ({ value: m.key as string, title: m.name, detail: m.hint }))} />
                {modeKey !== "transparent" && <p className="callout">This hides items on the card, not on Ink. Anyone can read them in the seal transaction.</p>}
              </section>
              <section>
                <h2 ref={itemsHeading} tabIndex={-1}>Add items <span className={`count num${over ? " is-over" : ""}`}>{items.length} of {tier.maxItems}</span></h2>
                {isDemo ? (
                  <>
                    <ul className="shelf" aria-label="Sample items">
                      {SAMPLE_ITEMS.map((item) => (
                        <li key={item.key}>
                          <button type="button" className="shelf-item" aria-pressed={has(item.key)} onClick={() => (has(item.key) ? remove(item.key) : add(item))}>
                            <ItemThumb art={item.art} seed={item.key} />
                            <span>{item.title}</span>
                            <svg className="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7" /></svg>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <details className="more"><summary>Add by contract address</summary><ItemForm onAdd={add} has={has} demoMode /></details>
                  </>
                ) : <ItemForm onAdd={add} has={has} demoMode={false} />}
                {items.length > 0 && (
                  <>
                    <h3>In this pack</h3>
                    <ul className="picked">
                      {items.map((item) => (
                        <li key={item.key}>
                          <ItemThumb art={item.art} seed={item.key} />
                          <span className="picked-text">{item.title}<span className="muted">{item.detail}</span></span>
                          <button type="button" className="button small" aria-label={`Remove ${item.title}`} onClick={() => remove(item.key)}>Remove</button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            </fieldset>

            <section className="builder-action plastic" aria-label="Seal this pack">
              <dl className="facts">
                <div><dt>Burn</dt><dd className="num">{formatWhole(tier.burn)} {TOKEN.symbol}</dd></div>
                <div><dt>Items</dt><dd className="num">{items.length} of {tier.maxItems}</dd></div>
              </dl>
              {problem && <p className="error" role="alert">{problem}</p>}
              {isDemo || (isConnected && !wrongChain) ? (
                <button type="button" className="button primary wide" onClick={seal} disabled={busy}>{busy ? step : isDemo ? "Seal demo pack" : "Burn and seal"}</button>
              ) : wrongChain ? (
                <button type="button" className="button primary wide" onClick={switchToInk} disabled={switching}>Switch to {NETWORK.name}</button>
              ) : (
                <button type="button" className="button primary wide" onClick={openWalletSheet}>Connect wallet to seal</button>
              )}
              <p className="sr-only" role="status">{step}</p>
              {!isDemo && items.some((i) => i.kind === "erc1155") && <p className="callout">ERC-1155 has no single-token approval. That step lets the vault move any token you hold in that collection until you revoke it.</p>}
              <p className="muted">{isDemo
                ? "In the demo, nothing is burned. A real burn is permanent, and ripping the pack doesn’t return it."
                : `The ${TOKEN.symbol} burn is permanent, and ripping the pack doesn’t return it. Your wallet asks for each approval first, then the seal.`}</p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
