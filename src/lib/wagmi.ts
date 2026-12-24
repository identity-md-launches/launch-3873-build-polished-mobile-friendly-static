import { QueryClient } from "@tanstack/react-query";
import { defineChain } from "viem";
import { createConfig, http } from "wagmi";
import { coinbaseWallet, injected } from "wagmi/connectors";
import { NETWORK, SITE } from "../config";

export const ink = defineChain({
  id: NETWORK.chainId,
  name: NETWORK.name,
  nativeCurrency: NETWORK.currency,
  rpcUrls: { default: { http: [NETWORK.rpcUrl] } },
  blockExplorers: { default: { name: "Ink Explorer", url: NETWORK.explorerUrl } },
});

export const wagmiConfig = createConfig({
  chains: [ink],
  // EIP-6963 lists every installed extension (MetaMask, Rabby, Phantom) under its own name.
  multiInjectedProviderDiscovery: true,
  connectors: [injected(), coinbaseWallet({ appName: SITE.name })],
  transports: { [ink.id]: http(NETWORK.rpcUrl, { batch: true }) },
});

export const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});
