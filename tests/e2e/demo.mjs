// Walks the built export (dist/) in demo mode. Run `npm run build` first.
import { assert, check, finish, launch, serve, watch } from "./lib.mjs";

const SHOTS = process.env.SHOTS;
const site = await serve("dist");
const browser = await launch();
const go = async (page, route) => { await page.goto(`${site.url}#/${route}`); await page.waitForSelector("h1"); };
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);

const inView = (page, selector) => page.locator(selector).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });

const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
phone.setDefaultTimeout(6000);
const page = await phone.newPage();
const seen = watch(page, new URL(site.url).origin);

await check("first phone screen shows the pack and the main action", async () => {
  await page.goto(site.url);
  const cta = await page.getByRole("link", { name: "Seal a pack" }).boundingBox();
  const pack = await page.locator(".hero-pack .pack-card").boundingBox();
  assert(cta.y + cta.height < 844, "main action is below the fold");
  assert(pack.y + pack.height * 0.75 < 844, `pack is cut off: ${JSON.stringify(pack)}`);
});
await check("main action opens the builder and moves focus to its heading", async () => {
  await page.getByRole("link", { name: "Seal a pack" }).click();
  await page.getByRole("heading", { level: 1, name: "Seal a pack" }).waitFor();
  assert(await page.evaluate(() => document.activeElement?.tagName === "H1"), "focus did not move");
  assert((await page.title()).startsWith("Seal a pack"), "title did not change");
});
await check("tier limit is enforced with a way out", async () => {
  for (const name of ["PRTSCN #1407", "Sample foil sticker", "0.05 WETH"]) await page.locator(".shelf-item", { hasText: name }).click();
  await page.getByRole("button", { name: "Seal demo pack" }).click();
  await page.getByText("Standard Seal holds 4 items. Remove 1 item or choose Blind Booster.").waitFor();
  await page.getByRole("radio", { name: /Blind Booster/ }).check();
  assert((await page.getByText("Standard Seal holds 4").count()) === 0, "error stayed after the fix");
  await page.getByText("25,000 $SHRINK").last().waitFor();
});
await check("modes change what the card shows", async () => {
  const label = () => page.locator(".builder-preview svg").getAttribute("aria-label");
  assert((await label()).includes("QUOTRONS #88"), "transparent hides items");
  await page.getByRole("radio", { name: /Light Mystery/ }).check();
  assert((await label()).includes("5 hidden items") && !(await label()).includes("QUOTRONS"), await label());
  await page.getByRole("radio", { name: /Blind Pool/ }).check();
  assert((await label()).includes("contents hidden"), await label());
  await page.getByText("Anyone can read them in the seal transaction").waitFor();
  await page.getByRole("radio", { name: /Transparent Slab/ }).check();
});
await check("address form explains errors, then adds an ERC-20", async () => {
  await page.getByText("Add by contract address").click();
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByText("Enter the full contract address").waitFor();
  assert(await page.evaluate(() => document.activeElement?.id === "item-address"), "first invalid field is not focused");
  await page.getByRole("radio", { name: "ERC-20" }).check();
  await page.getByLabel("Contract address on Ink").fill("0x4200000000000000000000000000000000000006");
  await page.getByLabel("Amount").fill("0.5");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.locator(".count", { hasText: "6 of 8" }).waitFor();
});
await check("card carries the seal line with a block number", async () => {
  const text = await page.locator(".builder-preview svg").textContent();
  assert(/FACTORY SEALED · UNOPENED SINCE BLOCK #[\d,]{8,}/.test(text), text);
});
await check("sealing makes a pack and starts its streak", async () => {
  await page.getByRole("button", { name: "Seal demo pack" }).click();
  await page.waitForTimeout(350);
  await shot(page, "sealing-390");
  assert(await inView(page, ".builder-preview .pack-card"), "the sealing animation plays off screen");
  await page.getByRole("heading", { name: "Pack #1201 is sealed" }).waitFor();
  await shot(page, "sealed-390");
  await page.getByRole("link", { name: "View my packs" }).click();
  await page.getByRole("article", { name: "Pack #1201" }).waitFor();
});
const pack = page.getByRole("article", { name: "Pack #1201" });
await check("sync splits rewards, and claim keeps the seal", async () => {
  await pack.getByRole("button", { name: "Nothing to claim" }).waitFor();
  await page.getByRole("button", { name: "Sync rewards" }).click();
  await pack.getByRole("button", { name: "Claim ETH" }).click();
  await page.getByText(/Claimed 0\.00\d+ ETH from pack #1201\. The seal is still intact\./).waitFor();
  await pack.getByRole("button", { name: "Rip the plastic" }).waitFor();
});
await check("rip dialog warns, closes on Escape and returns focus", async () => {
  await pack.getByRole("button", { name: "Rip the plastic" }).click();
  const dialog = page.getByRole("dialog", { name: "Rip the plastic on pack #1201?" });
  await dialog.getByText("This breaks the seal permanently.").waitFor();
  await dialog.getByText("The token becomes a Torn-Wrapper Souvenir NFT.").waitFor();
  await page.waitForTimeout(250);
  await shot(page, "rip-dialog-390");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert((await page.evaluate(() => document.activeElement?.textContent)) === "Rip the plastic", "focus was not restored");
});
await check("ripping leaves a souvenir that survives a reload", async () => {
  await pack.getByRole("button", { name: "Rip the plastic" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rip the plastic" }).click();
  const souvenir = page.getByRole("article", { name: "Souvenir #1201" });
  await souvenir.waitFor();
  await page.waitForTimeout(600);
  await shot(page, "ripping-390");
  assert(await page.evaluate(() => document.activeElement?.textContent === "Souvenir #1201"), "focus did not move to the souvenir");
  assert(await inView(page, ".pack-row:first-child > .pack-card"), "the rip animation plays off screen");
  assert((await souvenir.getByRole("button").count()) === 0, "souvenir can still be claimed or ripped");
  await page.reload();
  await souvenir.waitFor();
});
await check("calculator follows the formula and caps at day 90", async () => {
  const total = page.locator(".calculator .equation-total dd");
  assert((await total.textContent()) === "3.00x", `day 45 gave ${await total.textContent()}`);
  const slider = page.getByLabel(/Days sealed/);
  await slider.focus();
  await slider.press("End");
  assert((await total.textContent()) === "4.50x", `day 120 gave ${await total.textContent()}`);
  await page.locator(".calculator").getByRole("radio", { name: "Collector Slab" }).check();
  assert((await total.textContent()) === "6.00x", `slab gave ${await total.textContent()}`);
});
await check("demo bench ages, rips and wraps again", async () => {
  await go(page, "demo");
  await page.getByLabel(/Days sealed/).fill("90");
  await page.getByText("At the cap.").waitFor();
  await page.getByRole("button", { name: "Rip the plastic" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rip the plastic" }).click();
  await page.getByRole("heading", { name: "The seal is broken" }).waitFor();
  await page.getByRole("button", { name: "Wrap it again" }).click();
  await page.getByRole("button", { name: "Rip the plastic" }).waitFor();
  await page.waitForFunction(() => document.activeElement?.textContent === "Rip the plastic");
  await page.getByRole("button", { name: "Reset demo packs" }).click();
  await go(page, "packs");
  assert((await page.getByRole("article").count()) === 3, "reset did not restore three samples");
});
await check("connect sheet opens and closes", async () => {
  await page.getByRole("button", { name: "Connect" }).click();
  await page.getByRole("dialog", { name: "Connect a wallet" }).getByRole("button", { name: "Coinbase Wallet" }).waitFor();
  await page.waitForTimeout(250);
  await shot(page, "connect-390");
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
});
await check("demo mode makes no outside requests and logs no errors", async () => {
  assert(seen.external.length === 0, `requests: ${seen.external.slice(0, 3)}`);
  assert(seen.errors.length === 0, `errors: ${seen.errors.slice(0, 3)}`);
});

await check("phones without a wallet get links into wallet browsers", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" });
  const p = await context.newPage();
  await p.goto(site.url);
  await p.getByRole("button", { name: "Connect" }).click();
  for (const name of ["Open in MetaMask", "Open in Phantom"]) assert(/^https:/.test(await p.getByRole("link", { name }).getAttribute("href")), name);
  await p.getByText("Using Rabby?").waitFor();
  await p.waitForTimeout(250);
  await shot(p, "connect-phone");
  await context.close();
});

await Promise.all([320, 390, 700, 832, 1024, 1440].map((width) => check(`no sideways scroll at ${width}px`, async () => {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const p = await context.newPage();
  for (const route of ["", "seal", "packs", "demo"]) {
    await go(p, route);
    // body clips overflow for the rip animation, so measure elements rather than scrollWidth.
    const wide = await p.evaluate(() => [...document.querySelectorAll("main *, header *, footer *")]
      .filter((e) => !e.closest("svg") && !e.closest(".sr-only") && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      .map((e) => `${e.tagName}.${e.className}`));
    assert(wide.length === 0, `/${route}: ${wide.slice(0, 3)}`);
  }
  await context.close();
})));

await check("keyboard reaches the content, tabs and radios with a visible ring", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await context.newPage();
  await go(p, "seal");
  await p.keyboard.press("Tab");
  assert(await p.evaluate(() => document.activeElement?.className === "skip"), "skip link is not first");
  await p.keyboard.press("Enter");
  assert(await p.evaluate(() => document.activeElement?.id === "main"), "skip link did not reach main");
  await p.keyboard.press("Tab");
  await p.keyboard.press("ArrowDown");
  assert(await p.getByRole("radio", { name: /Blind Booster/ }).isChecked(), "arrow keys don't change the tier");
  const ring = await p.evaluate(() => getComputedStyle(document.activeElement.closest(".choice-option")).outlineWidth);
  assert(ring === "2px", `ring is ${ring}`);
  await shot(p, "focus-1280");
  await context.close();
});
await check("reduced motion replaces the shrink and rip movement", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const p = await context.newPage();
  await go(p, "demo");
  await p.getByRole("button", { name: "Rip the plastic" }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Rip the plastic" }).click();
  const names = await p.evaluate(() => document.getAnimations().map((a) => a.animationName).filter(Boolean));
  assert(names.every((n) => n === "fade"), `running: ${names}`);
  await context.close();
});
if ((process.env.BROWSER ?? "chromium") === "chromium") await check("a 200% browser font size still fits", async () => {
  // The browser's own setting, so rem breakpoints respond as they do for a real reader.
  const large = await launch({ args: ["--blink-settings=defaultFontSize=32"] });
  const p = await large.newPage({ viewport: { width: 640, height: 900 } });
  for (const route of ["", "seal", "packs", "demo"]) {
    await go(p, route);
    assert(await p.evaluate(() => getComputedStyle(document.body).fontSize === "32px"), "font size setting was ignored");
    const wide = await p.evaluate(() => [...document.querySelectorAll("main *, header *")].filter((e) => !e.closest("svg") && !e.closest(".sr-only") && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName));
    assert(wide.length === 0, `/${route}: ${wide.slice(0, 4)}`);
  }
  await shot(p, "large-text");
  await large.close();
});

await browser.close();
site.close();
finish();
