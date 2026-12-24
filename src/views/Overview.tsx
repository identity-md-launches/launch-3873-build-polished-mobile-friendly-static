import { CONTRACTS, CONTRACTS_READY, MODES, NETWORK, STREAK, TIERS, TOKEN, explorerAddress, type ContractKey } from "../config";
import { ItemThumb } from "../components/ItemArt";
import { PackCard } from "../components/PackCard";
import { StreakChart } from "../components/Streak";
import { sampleItem } from "../lib/demo";
import { formatWhole, formatX } from "../lib/format";
import { hrefFor } from "../lib/router";

const HERO_ITEMS = ["templar-214", "quotron-88", "prtscn-1407", "weth"].map(sampleItem);
const HERO_BLOCK = 60_549_112;

const CONTENTS = [
  { items: ["templar-931", "quotron-412", "prtscn-52"], title: "ERC-721 NFTs", text: "Templars of the Storm, QUOTRONS terminals, PRTSCN, or any other NFT on Ink." },
  { items: ["foil-3", "foil-9"], title: "ERC-1155 tokens", text: "Editions, stickers and passes. Choose how many copies go in." },
  { items: ["weth", "usdc"], title: "ERC-20 baskets", text: "Several tokens in one pack, each with its own amount." },
];

export function Overview() {
  return (
    <>
      <section className="hero wrap">
        <div className="hero-copy">
          <h1 tabIndex={-1}>Shrink-wrap your Ink NFTs.</h1>
          <p className="lead">Seal NFTs and tokens inside one tamper-evident Mint-in-Box pack. It gains reward weight for {STREAK.capDays} days while the plastic stays on.</p>
          <div className="actions">
            <a className="button primary" href={hrefFor("seal")}>Seal a pack</a>
            <a className="button" href={hrefFor("demo")}>Rip a sample</a>
          </div>
        </div>
        <figure className="hero-pack">
          <PackCard tier={TIERS[2]} mode={MODES[0]} items={HERO_ITEMS} block={HERO_BLOCK} tokenId="1042" interactive />
          <figcaption className="muted">Sample pack with sample artwork</figcaption>
        </figure>
      </section>

      <section className="wrap section split" aria-labelledby="inside">
        <div>
          <h2 id="inside">What fits in a pack</h2>
          <p>Everything inside becomes one Sealed Pack NFT that you can hold, send or sell. The items stay in the vault until the owner rips the seal.</p>
        </div>
        <ul className="contents-list">
          {CONTENTS.map((c) => (
            <li key={c.title}>
              <span className="thumb-row">{c.items.map((k) => { const i = sampleItem(k); return <ItemThumb key={k} art={i.art} seed={i.key} />; })}</span>
              <div><h3>{c.title}</h3><p>{c.text}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap section" aria-labelledby="tiers">
        <h2 id="tiers">Three heat-seal tiers</h2>
        <p>Sealing burns {TOKEN.symbol} for good. A bigger burn fits more items and starts at a higher weight.</p>
        <table className="tier-table">
          <thead><tr><th scope="col">Tier</th><th scope="col">{TOKEN.symbol} burned</th><th scope="col">Items</th><th scope="col">Base weight</th></tr></thead>
          <tbody>
            {TIERS.map((t) => (
              <tr key={t.key}>
                <th scope="row">{t.name}</th>
                <td data-label="Burn">{formatWhole(t.burn)}</td>
                <td data-label="Items">Up to {t.maxItems}</td>
                <td data-label="Base">{formatX(t.base, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="wrap section split split-wide" aria-labelledby="streak">
        <div>
          <h2 id="streak">Weight builds for {STREAK.capDays} days</h2>
          <p>A new pack starts at its tier’s base weight. The streak climbs a little every day and reaches 3.0x on day {STREAK.capDays}, then holds.</p>
          <p>Weight sets how ETH in the streak vault is shared between sealed packs. The amount depends on what the vault receives, and it can be zero. Claiming never breaks the seal.</p>
          <ul className="legend">{TIERS.map((t) => <li key={t.key} className={`legend-${t.key}`}>{t.name}</li>)}</ul>
        </div>
        <StreakChart />
      </section>

      <section className="wrap section split" aria-labelledby="ripping">
        <div className="pair">
          <PackCard tier={TIERS[0]} mode={MODES[0]} items={HERO_ITEMS.slice(0, 2)} block={HERO_BLOCK} state="sealed" />
          <PackCard tier={TIERS[0]} mode={MODES[0]} items={[]} block={HERO_BLOCK} state="torn" />
        </div>
        <div>
          <h2 id="ripping">Ripping can’t be undone</h2>
          <p>Rip the plastic and the items go to your wallet. The streak ends, and the token turns into a Torn-Wrapper Souvenir that shows the pack was opened.</p>
          <p>That is the tamper evidence: a pack is either factory sealed since a known block, or visibly torn.</p>
        </div>
      </section>

      <section className="wrap section" aria-labelledby="security">
        <div className="plastic security">
          <div>
            <h2 id="security">Only the pack owner can open it</h2>
            <p>Shrink Wrapped is non-custodial. The vault has zero admin withdrawal functions, so no team key can take sealed items out.</p>
            <p>Only the current owner of a Sealed Pack NFT can ever call <code>ripSeal</code>. Sell or send the pack, and that right goes with it.</p>
            <p>{CONTRACTS_READY
              ? "Read the contract source on Ink Explorer before you seal anything. This site makes no audit claim."
              : "The contracts aren’t published here yet, so you can’t check this on Ink today. Read their source once the addresses appear below. This site makes no audit claim."}</p>
          </div>
          <dl className="contracts">
            <div><dt>Network</dt><dd>{NETWORK.name}, chain {NETWORK.chainId}</dd></div>
            {(Object.keys(CONTRACTS) as ContractKey[]).map((key) => {
              const address: string = CONTRACTS[key];
              return <div key={key}><dt><code>{key}</code></dt><dd>{address ? <a className="address" href={explorerAddress(address)} target="_blank" rel="noreferrer">{address}</a> : "Not set yet"}</dd></div>;
            })}
          </dl>
        </div>
      </section>
    </>
  );
}
