import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import "@fontsource-variable/oxanium/wght.css";
import "@fontsource-variable/geist/wght.css";
import "./styles.css";
import { App } from "./App";
import { queryClient, wagmiConfig } from "./lib/wagmi";

// Lets styles.css show a focus ring on radio rows in Safari. See .choice-option.
addEventListener("keydown", () => { document.documentElement.dataset.input = "keyboard"; }, true);
addEventListener("pointerdown", () => { delete document.documentElement.dataset.input; }, true);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </WagmiProvider>
  </StrictMode>,
);
