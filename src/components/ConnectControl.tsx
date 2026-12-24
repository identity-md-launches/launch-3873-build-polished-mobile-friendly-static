import { useEffect, useSyncExternalStore } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain, type Connector } from "wagmi";
import { NETWORK, explorerAddress } from "../config";
import { explainError } from "../lib/errors";
import { shortAddress } from "../lib/format";
import { OPEN_IN, isMobileBrowser } from "../lib/open-in";
import { WALLET_ICONS } from "../lib/wallet-icons";
import { CloseButton, Dialog } from "./Dialog";

let sheetOpen = false;
const listeners = new Set<() => void>();
const setSheet = (open: boolean) => { sheetOpen = open; listeners.forEach((l) => l()); };
/** Any view can open the one wallet sheet. */
export const openWalletSheet = () => setSheet(true);

export function useWallet() {
  const { address, chainId, isConnected } = useConnection();
  return { address, isConnected, wrongChain: isConnected && chainId !== NETWORK.chainId };
}

export function useSwitchToInk() {
  const { mutate, isPending, error } = useSwitchChain();
  return { switchToInk: () => mutate({ chainId: NETWORK.chainId }), isPending, error };
}

const iconFor = (c: Connector) => c.icon ?? (c.id === "coinbaseWalletSDK" ? WALLET_ICONS.coinbase : undefined);

export function ConnectControl() {
  const open = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => sheetOpen);
  const { address, isConnected, wrongChain } = useWallet();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const { switchToInk, isPending: switching, error: switchError } = useSwitchToInk();
  const mobile = isMobileBrowser();

  useEffect(() => { if (isConnected) setSheet(false); }, [isConnected]);

  // The generic browser row only helps when discovery found no named extension.
  const named = connectors.some((c) => c.type === "injected" && c.id !== "injected");
  const listed = [...connectors.filter((c) => c.type === "injected"), ...connectors.filter((c) => c.type !== "injected")]
    .filter((c) => !(c.id === "injected" && (named || mobile)));
  const labelFor = (c: Connector) =>
    c.id === "injected" ? "Browser wallet" : c.id === "coinbaseWalletSDK" ? (mobile ? "Coinbase Smart Wallet" : "Coinbase Wallet") : c.name;
  const close = () => { connect.reset(); setSheet(false); };

  return (
    <>
      <button type="button" className="button" onClick={wrongChain ? switchToInk : openWalletSheet} disabled={switching}>
        {wrongChain ? `Switch to ${NETWORK.name}` : isConnected && address ? shortAddress(address) : "Connect"}
      </button>
      {switchError && wrongChain && <p className="switch-error" role="alert">{explainError(switchError)} <button type="button" className="link-button" onClick={openWalletSheet}>Open wallet options</button></p>}
      <Dialog open={open} onClose={close} titleId="wallet-title">
        <div className="dialog-head">
          <h2 id="wallet-title">{isConnected ? "Your wallet" : "Connect a wallet"}</h2>
          <CloseButton onClick={close} />
        </div>
        {isConnected && address ? (
          <>
            <p className="address">{address}</p>
            <p className="muted">{wrongChain ? `On another network. Switch to ${NETWORK.name} to use this site.` : `Connected on ${NETWORK.name}.`}</p>
            <div className="wallet-rows">
              <a className="wallet-row" href={explorerAddress(address)} target="_blank" rel="noreferrer">View wallet on Ink Explorer</a>
              <button type="button" className="wallet-row" onClick={() => { disconnect.mutate({}); close(); }}>Disconnect</button>
            </div>
          </>
        ) : (
          <>
            <div className="wallet-rows">
              {mobile && OPEN_IN.map((w) => (
                <a key={w.id} className="wallet-row" href={w.href(window.location.href)}>
                  <img src={WALLET_ICONS[w.id]} width={28} height={28} alt="" />Open in {w.name}
                </a>
              ))}
              {listed.map((c) => {
                const icon = iconFor(c);
                const waiting = connect.isPending && connect.variables?.connector === c;
                return (
                  <button type="button" key={c.uid} className="wallet-row" disabled={connect.isPending} onClick={() => connect.mutate({ connector: c })}>
                    {icon
                      ? <img src={icon} width={28} height={28} alt="" />
                      : <svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 9h16a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h13M19 16h1" /></svg>}
                    {labelFor(c)}{waiting && <span className="muted">Check your wallet</span>}
                  </button>
                );
              })}
            </div>
            {mobile && <p className="muted">Using Rabby? Open this page in the Rabby app’s browser, then connect.</p>}
            {connect.error && !connect.isPending && <p className="error" role="alert">{(connect.error.name as string) === "ProviderNotFoundError" ? "No wallet found in this browser. Install MetaMask, Rabby or Phantom, then reload." : explainError(connect.error)}</p>}
          </>
        )}
      </Dialog>
    </>
  );
}
