import http from "node:http";
import zlib from "node:zlib";

const host = process.env.BUDGET_HOST ?? "demo.localhost:3000";
const port = Number(process.env.BUDGET_PORT ?? 3000);
const routes = [
  { path: "/", limitKb: 170, tier: "public" },
  { path: "/menu", limitKb: 170, tier: "public" },
  { path: "/visit", limitKb: 170, tier: "public" },
  { path: "/gallery", limitKb: 170, tier: "public" },
  { path: "/about", limitKb: 170, tier: "public" },
  { path: "/privacy", limitKb: 170, tier: "public" },
  { path: "/terms", limitKb: 170, tier: "public" },
  { path: "/rewards/login", limitKb: 170, tier: "customer" },
  { path: "/staff/login", limitKb: 200, tier: "staff" },
  { path: "/owner/login", limitKb: 250, tier: "owner" },
];

function httpGet(reqPath, reqHost) {
  return new Promise((resolve, reject) => {
    const req = http.get(
      { hostname: "127.0.0.1", port, path: reqPath, headers: { Host: reqHost } },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks) }));
      },
    );
    req.on("error", reject);
  });
}

let failed = false;
for (const r of routes) {
  const { status, body } = await httpGet(r.path, host);
  if (status !== 200) {
    console.error(`FAIL  ${r.path} returned HTTP ${status}`);
    failed = true;
    continue;
  }
  const html = body.toString("utf8");
  const urls = new Set();
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = m[1] ?? "";
    if (/\bnomodule\b/i.test(attrs)) continue;
    const src = attrs.match(/\bsrc="(\/_next\/static\/[^"]+\.js)"/i)?.[1];
    if (src) urls.add(src);
  }
  for (const p of html.matchAll(/<link[^>]+as="script"[^>]+href="(\/_next\/static\/[^"]+\.js)"/gi)) {
    if (p[1]) urls.add(p[1]);
  }

  let raw = 0;
  let gz = 0;
  for (const u of urls) {
    const asset = await httpGet(u, host);
    raw += asset.body.length;
    gz += zlib.gzipSync(asset.body, { level: 9 }).length;
  }

  const gzKb = gz / 1024;
  const pass = gzKb <= r.limitKb;
  if (!pass) failed = true;
  console.log(
    `${pass ? "PASS" : "FAIL"}  ${r.path.padEnd(10)} (${r.tier})  ${gzKb.toFixed(1)} KB gzip  (${(raw / 1024).toFixed(1)} KB raw, ${urls.size} scripts, budget ${r.limitKb} KB, left ${(r.limitKb - gzKb).toFixed(1)} KB)`,
  );
}

if (failed) process.exit(1);
