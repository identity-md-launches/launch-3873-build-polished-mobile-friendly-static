import { useState } from "react";
import { formatEth } from "../lib/format";
import { CloseButton, Dialog } from "./Dialog";

interface RipDialogProps {
  packId: string;
  open: boolean;
  pendingWei: bigint | null;
  demo: boolean;
  onClose: () => void;
  /** Resolves once the seal is broken. Throws a readable error to keep the dialog open. */
  onRip: () => Promise<void>;
}

export function RipDialog({ packId, open, pendingWei, demo, onClose, onRip }: RipDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => { setError(""); onClose(); };
  const rip = async () => {
    setBusy(true);
    setError("");
    try {
      await onRip();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={close} titleId="rip-title" busy={busy}>
      <div className="dialog-head">
        <h2 id="rip-title">Rip the plastic on pack #{packId}?</h2>
        {!busy && <CloseButton onClick={close} />}
      </div>
      <p>This breaks the seal permanently. Nobody can reseal this pack, including you.</p>
      <ul className="plain-list">
        <li>The items inside go to your wallet.</li>
        <li>The streak ends, and the pack stops earning weight.</li>
        <li>The token becomes a Torn-Wrapper Souvenir NFT.</li>
      </ul>
      {pendingWei !== null && pendingWei > 0n && (
        <p className="callout">Claim the pending {formatEth(pendingWei)} first. It may not be claimable after the rip.</p>
      )}
      {pendingWei === null && (
        <p className="callout">This pack’s rewards couldn’t be read. Any pending ETH may not be claimable after the rip.</p>
      )}
      {demo && <p className="muted">Demo pack: no wallet or real items are involved.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button" onClick={close} disabled={busy}>Keep it sealed</button>
        <button type="button" className="button danger" onClick={rip} disabled={busy}>{busy ? "Ripping, check your wallet" : "Rip the plastic"}</button>
      </div>
    </Dialog>
  );
}
