import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import * as playwright from "playwright";

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };

/** Serve a static export under a subpath, the way an IPFS gateway does. */
export async function serve(root, prefix = "/ipfs/example/") {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://local").pathname);
    if (!path.startsWith(prefix)) return void res.writeHead(404).end();
    const file = normalize(path.slice(prefix.length) || "index.html");
    try {
      const body = await readFile(join(root, file));
      res.setHeader("content-type", MIME[extname(file)] ?? "application/octet-stream");
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}${prefix}`, close: () => server.close() };
}

export const launch = (options) => playwright[process.env.BROWSER ?? "chromium"].launch(options);

let failures = 0;
export async function check(name, run) {
  try { await run(); console.log(`ok    ${name}`); }
  catch (error) { failures++; console.log(`FAIL  ${name}\n      ${String(error.message).split("\n").slice(0, 6).join("\n      ")}`); }
}
export function finish() {
  console.log(failures ? `${failures} checks failed` : "All checks passed");
  process.exitCode = failures ? 1 : 0;
}
export function assert(condition, message) { if (!condition) throw new Error(message); }

/** Record page errors, console errors, failed local files and requests that leave the site. */
export function watch(page, origin) {
  const seen = { errors: [], external: [] };
  page.on("pageerror", (e) => seen.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") seen.errors.push(m.text()); });
  page.on("request", (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(origin)) seen.external.push(r.url()); });
  return seen;
}
