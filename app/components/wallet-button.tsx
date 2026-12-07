import { useState } from "react";
import { useAccount, useDisconnect } from "wagmi";
import { chain, errorMessage } from "~/lib/chain";
import { connectedWallet } from "~/lib/wallet.client";
import { Button } from "./ui/button";

export default function WalletButton() {
  const { address, chainId } = useAccount();
  const { disconnect } = useDisconnect();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const connected = !!address && chainId === chain.id;

  async function onClick() {
    setError("");
    if (connected) { disconnect(); return; }
    setPending(true);
    try { await connectedWallet(); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setPending(false); }
  }

  return (
    <div className="relative">
      <Button type="button" onClick={onClick} disabled={pending}
        title={connected ? address + " · Disconnect" : undefined}>
        {pending ? "Connecting…" : connected ? address.slice(0, 6) + "…" + address.slice(-4)
          : address ? "Switch network" : "Connect wallet"}
      </Button>
      {error && <p role="alert" className="absolute right-0 top-full mt-2 w-72 rounded-lg border bg-popover p-3 text-sm shadow">{error}</p>}
    </div>
  );
}
