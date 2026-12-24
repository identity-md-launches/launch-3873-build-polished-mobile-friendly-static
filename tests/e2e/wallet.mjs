// Exercises the live wallet path on a local chain: Foundry's anvil with chain ID 57073 and the
// contracts in fixtures/. Needs `forge` and `anvil`. Nothing reaches Ink.
import { execFileSync, spawn } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, encodeFunctionData, http, keccak256, encodeAbiParameters, parseEther } from "viem";
import { build } from "vite";
import { assert, check, finish, launch, serve, watch } from "./lib.mjs";

const TMP = "tests/e2e/.tmp";
const RPC = "http://127.0.0.1:8957";
const PUBLIC_RPC = "https://rpc-gel.inkonchain.com";
const SHOTS = process.env.SHOTS;
await rm(TMP, { recursive: true, force: true });
await mkdir(TMP, { recursive: true });

execFileSync("forge", ["build", "--offline", "--root", "tests/e2e", "--contracts", "fixtures", "--out", ".tmp/out", "--cache-path", ".tmp/cache"], { stdio: "ignore" });
const anvil = spawn("anvil", ["--port", "8957", "--chain-id", "57073", "--silent"], { stdio: "ignore" });
const chain = { id: 57073, name: "Ink", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } };
const reader = createPublicClient({ chain, transport: http(RPC), pollingInterval: 50 });
for (let i = 0; i < 100; i++) { try { await reader.getChainId(); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
const [account] = await reader.request({ method: "eth_accounts" });
const signer = createWalletClient({ account, chain, transport: http(RPC) });

const abis = {};
async function deploy(name, args = []) {
  const artifact = JSON.parse(await readFile(`${TMP}/out/TestContracts.sol/${name}.json`, "utf8"));
  abis[name] = artifact.abi;
  const receipt = await reader.waitForTransactionReceipt({ hash: await signer.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object, args }) });
  return receipt.contractAddress;
}
const send = async (name, address, functionName, args = []) => reader.waitForTransactionReceipt({ hash: await signer.writeContract({ address, abi: abis[name], functionName, args }) });
const read = (name, address, functionName, args = []) => reader.readContract({ address, abi: abis[name], functionName, args });

const shrink = await deploy("TestERC20", ["SHRINK", 18, parseEther("60000")]);
const usd = await deploy("TestERC20", ["TUSD", 6, 1_000_000_000n]);
const nft = await deploy("TestERC721");
const multi = await deploy("TestERC1155");
const seal = await deploy("TestSealNFT");
const vault = await deploy("TestPackVault", [shrink, seal]);
const streak = await deploy("TestStreakVault", [seal]);
await send("TestERC721", nft, "mint", [7n]);
await send("TestERC1155", multi, "mint", [3n, 5n]);

// Build a copy of the site with only the four config addresses filled in.
await cp("src", `${TMP}/site/src`, { recursive: true });
await cp("index.html", `${TMP}/site/index.html`);
await cp("public", `${TMP}/site/public`, { recursive: true });
let config = await readFile("src/config.ts", "utf8");
for (const [key, value] of Object.entries({ SHRINK_TOKEN: shrink, SHRINK_SEAL_NFT: seal, SHRINK_PACK_VAULT: vault, SHRINK_STREAK_VAULT: streak })) {
  config = config.replace(new RegExp(`${key}: "[^"]*"`), `${key}: "${value}"`);
}
await writeFile(`${TMP}/site/src/config.ts`, config);
await build({ root: `${TMP}/site`, base: "./", configFile: false, logLevel: "error" });

const site = await serve(`${TMP}/site/dist`);
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
context.setDefaultTimeout(10_000);
const page = await context.newPage();
const seen = watch(page, new URL(site.url).origin);
const rpc = async (body) => (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body })).text();
// Token IDs whose pendingRewards() read should fail.
const unreadable = new Set();
await page.route(`${PUBLIC_RPC}/**`, async (route) => {
  const body = route.request().postData();
  const calls = [JSON.parse(body ?? "[]")].flat();
  const blocked = [...unreadable].map((id) => encodeFunctionData({ abi: abis.TestStreakVault, functionName: "pendingRewards", args: [id] }));
  const failed = new Set(calls.filter((c) => c.method === "eth_call" && blocked.includes(c.params[0].data)).map((c) => c.id));
  const reply = JSON.parse(await rpc(body));
  const answer = (r) => (failed.has(r.id) ? { jsonrpc: "2.0", id: r.id, error: { code: -32000, message: "header not found" } } : r);
  await route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(Array.isArray(reply) ? reply.map(answer) : answer(reply)) });
});

// A wallet that starts on Ethereum, doesn't know Ink, and can be told to decline.
const wallet = { authorized: false, chain: "0x1", knowsInk: false, decline: false, added: null, sent: 0 };
await page.exposeFunction("testWallet", async (method, params) => {
  if (method === "eth_requestAccounts") wallet.authorized = true;
  if (method === "eth_requestAccounts" || method === "eth_accounts") return { result: wallet.authorized ? [account] : [] };
  if (method === "eth_chainId") return { result: wallet.chain };
  if (method === "wallet_switchEthereumChain") {
    if (!wallet.knowsInk) return { error: { code: 4902, message: "Unrecognized chain ID" } };
    wallet.chain = params[0].chainId; return { result: null, chain: wallet.chain };
  }
  if (method === "wallet_addEthereumChain") { wallet.added = params[0]; wallet.knowsInk = true; wallet.chain = params[0].chainId; return { result: null, chain: wallet.chain }; }
  if (method === "wallet_requestPermissions" || method === "wallet_revokePermissions") return { result: [] };
  if (method === "eth_sendTransaction") {
    if (wallet.decline) return { error: { code: 4001, message: "User rejected the request." } };
    wallet.sent++;
  }
  return JSON.parse(await rpc(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params ?? [] })));
});
await page.addInitScript(() => {
  const handlers = {};
  const provider = {
    on: (e, f) => { (handlers[e] ??= []).push(f); }, removeListener: (e, f) => { handlers[e] = (handlers[e] ?? []).filter((x) => x !== f); },
    request: async ({ method, params }) => {
      const { result, error, chain } = await window.testWallet(method, params);
      if (error) throw Object.assign(new Error(error.message), error);
      if (chain) (handlers.chainChanged ?? []).forEach((f) => f(chain));
      return result;
    },
  };
  const icon = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>";
  const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info: { uuid: "7a1c0000-0000-4000-8000-000000000001", name: "Test Wallet", icon, rdns: "test.wallet" }, provider }) }));
  window.addEventListener("eip6963:requestProvider", announce);
  announce();
});
const shot = (name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : null);
const addItem = async (kind, address, fields) => {
  await page.getByRole("radio", { name: kind }).check();
  await page.getByLabel("Contract address on Ink").fill(address);
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Add item" }).click();
};
/** The header must fit narrow phones with the label it shows now and with the widest address label. */
const headerFits = async (name) => {
  await page.evaluate(() => document.fonts.ready);
  const problems = [];
  for (const width of [320, 340, 352, 360, 368, 369, 390]) {
    await page.setViewportSize({ width, height: 844 });
    problems.push(...await page.evaluate(() => {
      const button = document.querySelector(".site-wallet .button");
      const label = button.textContent;
      const found = [];
      for (const text of [label, "0xDDDD…DDDD"]) {
        button.textContent = text;
        const right = Math.max(...[...document.querySelectorAll(".site-head nav a, .site-wallet .button")].map((e) => e.getBoundingClientRect().right));
        const { height } = button.getBoundingClientRect();
        if (right > innerWidth + 0.5 || document.documentElement.scrollWidth > innerWidth) found.push(`${text} reaches ${Math.round(right)}px of ${innerWidth}px`);
        if (height < 44) found.push(`button is ${height}px tall`);
      }
      button.textContent = label;
      return found;
    }));
  }
  await page.setViewportSize({ width: 320, height: 844 });
  await shot(`header-320-${name}`);
  await page.setViewportSize({ width: 1280, height: 900 });
  assert(problems.length === 0, problems.join("; "));
};

await check("setting four addresses turns demo mode off", async () => {
  await page.goto(`${site.url}#/packs`);
  await page.getByRole("heading", { name: "Connect to see your packs" }).waitFor();
  assert((await page.getByText("Demo mode.").count()) === 0, "demo note still shown");
});
await check("an EIP-6963 wallet is listed by name and connects", async () => {
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  assert((await page.getByRole("button", { name: "Browser wallet" }).count()) === 0, "generic row shown beside a named wallet");
  await page.getByRole("button", { name: "Test Wallet" }).click();
  await page.getByRole("button", { name: "Switch to Ink" }).first().waitFor();
});
await check("header fits narrow phones on the wrong network", () => headerFits("wrong-network"));
await check("wrong network adds Ink with the right parameters", async () => {
  assert(wallet.chain === "0x1", "wallet changed network without being asked");
  await page.getByRole("banner").getByRole("button", { name: "Switch to Ink" }).click();
  await page.getByText("No packs in this wallet yet").waitFor();
  await page.getByRole("button", { name: /^0x/ }).waitFor();
  assert(wallet.added.chainId === "0xdef1" && wallet.added.rpcUrls[0] === PUBLIC_RPC && wallet.added.blockExplorerUrls[0] === "https://explorer.inkonchain.com", JSON.stringify(wallet.added));
});
await check("header fits narrow phones with an address", () => headerFits("address"));
await check("items are checked on chain before they're added", async () => {
  await page.getByRole("link", { name: "Seal a pack" }).click();
  await addItem("ERC-721", nft, { "Token ID": "999" });
  await page.getByText(/Another wallet owns that NFT|No ERC-721 token has that address/).waitFor();
  await addItem("ERC-20", usd, { Amount: "5000" });
  await page.getByText("This wallet holds less than that amount").waitFor();
  await addItem("ERC-721", nft, { "Token ID": "7" });
  await page.locator(".picked", { hasText: "Test Terminal #7" }).waitFor();
  await addItem("ERC-1155", multi, { "Token ID": "3", Copies: "2" });
  await page.locator(".count", { hasText: "2 of 4" }).waitFor();
  await addItem("ERC-20", usd, { Amount: "25" });
  await page.locator(".count", { hasText: "3 of 4" }).waitFor();
  // $SHRINK as an item too: the burn and the deposit share one allowance.
  await addItem("ERC-20", shrink, { Amount: "100" });
  await page.locator(".count", { hasText: "4 of 4" }).waitFor();
});
await check("card preview reads the real block", async () => {
  const block = await reader.getBlockNumber();
  await page.waitForFunction((n) => document.querySelector(".builder-preview svg")?.textContent?.includes(`BLOCK #${n}`), String(block), { timeout: 15_000 });
});
await check("declining in the wallet leaves everything in place", async () => {
  wallet.decline = true;
  await page.getByRole("button", { name: "Burn and seal" }).click();
  await page.getByText("You declined the request in your wallet. Nothing was sent.").waitFor();
  wallet.decline = false;
  assert(wallet.sent === 0, "a transaction was sent");
  await shot("live-builder");
});
let receipt;
await check("approve, burn and seal", async () => {
  await page.getByRole("button", { name: "Burn and seal" }).click();
  await page.getByRole("heading", { name: "Pack #1 is sealed" }).waitFor({ timeout: 40_000 });
  assert(wallet.sent === 5, `expected 4 approvals and 1 seal, sent ${wallet.sent}`);
  assert((await read("TestERC20", shrink, "balanceOf", [account])) === parseEther("49900"), "burn amount is wrong");
  assert((await read("TestERC20", usd, "balanceOf", [vault])) === 25_000_000n, "ERC-20 decimals are wrong");
  assert((await read("TestERC721", nft, "ownerOf", [7n])).toLowerCase() === vault.toLowerCase(), "NFT did not move");
  assert((await read("TestERC1155", multi, "balanceOf", [vault, 3n])) === 2n, "ERC-1155 copies are wrong");
  assert((await read("TestERC20", shrink, "allowance", [account, vault])) === 0n, "allowance was left over");
  await shot("live-sealed");
});
await check("receipt proves the on-chain commitment", async () => {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download receipt" }).click()]);
  receipt = JSON.parse(await readFile(await download.path(), "utf8"));
  const items = receipt.items.map((i) => ({ kind: i.kind, token: i.token, id: BigInt(i.id), amount: BigInt(i.amount) }));
  const hash = keccak256(encodeAbiParameters([{ type: "tuple[]", components: [{ name: "kind", type: "uint8" }, { name: "token", type: "address" }, { name: "id", type: "uint256" }, { name: "amount", type: "uint256" }] }, { type: "bytes32" }], [items, receipt.salt]));
  assert(hash === (await read("TestPackVault", vault, "commitments", [1n])), "commitment does not match");
});
await check("dashboard lists the pack, syncs and claims", async () => {
  await page.getByRole("link", { name: "View my packs" }).click();
  const pack = page.getByRole("article", { name: "Pack #1" });
  await pack.getByText("Standard Seal, Transparent Slab.").waitFor();
  await pack.getByRole("button", { name: "Nothing to claim" }).waitFor();
  await reader.waitForTransactionReceipt({ hash: await signer.sendTransaction({ to: streak, value: parseEther("0.25") }) });
  await page.getByRole("button", { name: "Sync rewards" }).click();
  await pack.getByText("0.25 ETH").waitFor();
  await shot("live-packs");
  await pack.getByRole("button", { name: "Claim ETH" }).click();
  await page.getByText("Claimed 0.25 ETH from pack #1. The seal is still intact.").waitFor();
  assert((await read("TestPackVault", vault, "packs", [1n]))[4] === false, "claim broke the seal");
});
await check("a failed reward read is never shown as zero or as a full total", async () => {
  await send("TestSealNFT", seal, "mint", [account]);
  const summary = page.locator(".summary .facts > div").last();
  const button = (id, name) => page.getByRole("article", { name: `Pack #${id}` }).getByRole("button", { name, exact: true });
  const expectSummary = async (text) => { await page.reload(); await summary.waitFor(); assert((await summary.innerText()).replace(/\s+/g, " ") === text, `summary reads "${await summary.innerText()}", expected "${text}"`); };
  unreadable.add(2n);
  await expectSummary("Pending (partial) 0 ETH");
  await button(1, "Nothing to claim").waitFor();
  await reader.waitForTransactionReceipt({ hash: await signer.sendTransaction({ to: streak, value: parseEther("1") }) });
  await send("TestStreakVault", streak, "sync");
  await expectSummary("Pending (partial) 1 ETH");
  assert(await button(1, "Claim ETH").isEnabled(), "a readable reward can't be claimed");
  assert(await button(2, "Rewards unavailable").isDisabled(), "an unread reward can be claimed");
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 844 }); await shot(`rewards-partial-${width}`); }
  await page.setViewportSize({ width: 1280, height: 900 });
  await button(2, "Rip the plastic").click();
  await page.getByRole("dialog").getByText("This pack’s rewards couldn’t be read.").waitFor();
  await page.getByRole("button", { name: "Keep it sealed" }).click();
  unreadable.add(1n);
  await expectSummary("Pending Unavailable");
  unreadable.clear();
  await expectSummary("Pending 1 ETH");
  await button(2, "Nothing to claim").waitFor();
});
await check("packs stay reachable without Enumerable", async () => {
  await send("TestSealNFT", seal, "setEnumerable", [false]);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("tracked")).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.getByLabel("Missing a pack? Add it by token ID").fill("42");
  await page.getByRole("button", { name: "Add pack" }).click();
  await page.getByText(/Another wallet owns pack #42|No pack has token ID 42/).waitFor();
  await page.getByLabel("Missing a pack? Add it by token ID").fill("1");
  await page.getByRole("button", { name: "Add pack" }).click();
  await page.getByRole("article", { name: "Pack #1" }).waitFor();
});
await check("ripSeal returns the items and leaves a souvenir", async () => {
  await page.getByRole("article", { name: "Pack #1" }).getByRole("button", { name: "Rip the plastic" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rip the plastic" }).click();
  await page.getByRole("article", { name: "Souvenir #1" }).waitFor({ timeout: 15_000 });
  assert((await read("TestERC721", nft, "ownerOf", [7n])).toLowerCase() === account.toLowerCase(), "NFT did not come back");
  assert((await read("TestPackVault", vault, "packs", [1n]))[4] === true, "pack is not ripped");
});
await check("disconnect returns to the connect prompt, with no page errors", async () => {
  await page.getByRole("button", { name: /^0x/ }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("heading", { name: "Connect to see your packs" }).waitFor();
  assert(seen.errors.length === 0, seen.errors.slice(0, 3).join(" | "));
});

await browser.close();
site.close();
anvil.kill();
await rm(TMP, { recursive: true, force: true });
finish();
