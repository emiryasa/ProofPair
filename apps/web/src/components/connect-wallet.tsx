"use client";

import { CHAIN_ID } from "@proofpair/core";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { errorMessage, shorten } from "@/lib/format";

const button = "cursor-pointer font-semibold text-emerald-300 hover:underline disabled:opacity-50";

export function ConnectWallet() {
  const { address, chainId } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();
  const error = connect.error ?? switchChain.error;

  return (
    <div className="flex items-center gap-3 rounded-lg border border-neutral-800 px-3! py-2! text-xs text-neutral-300">
      {!address ? (
        <button
          className={button}
          disabled={connect.isPending}
          onClick={() => connect.mutate({ connector: connectors[0], chainId: CHAIN_ID })}
        >
          {connect.isPending ? "Connecting…" : "Connect wallet"}
        </button>
      ) : (
        <>
          <code>{shorten(address)}</code>
          {chainId !== CHAIN_ID && (
            <button className={button} onClick={() => switchChain.mutate({ chainId: CHAIN_ID })}>
              Switch to Base Sepolia
            </button>
          )}
          <button className={button} onClick={() => disconnect.mutate()}>
            Disconnect
          </button>
        </>
      )}
      {error && <span role="alert" className="text-red-300">{errorMessage(error)}</span>}
    </div>
  );
}
