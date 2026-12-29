import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Measures gzipped first-load JS from Next.js build output (TRD section 10).
// Budgets (KB = 1024 bytes): public/customer <= 170 KB, staff <= 200 KB, owner <= 250 KB.
const BUDGET_KB = {
  public: 170,
  staff: 200,
  owner: 250,
};

const nextDir = path.resolve(process.cwd(), ".next");
const htmlCandidates = [
  { route: "/", file: path.join(nextDir, "server", "app", "index.html"), tier: "public" },
  { route: "/menu", file: path.join(nextDir, "server", "app", "menu.html"), tier: "public" },
  { route: "/rewards", file: path.join(nextDir, "server", "app", "rewards.html"), tier: "public" },
  { route: "/staff", file: path.join(nextDir, "server", "app", "staff.html"), tier: "staff" },
  { route: "/owner", file: path.join(nextDir, "server", "app", "owner.html"), tier: "owner" },
];

function gzipSize(filePath) {
  const buf = fs.readFileSync(filePath);
  return zlib.gzipSync(buf, { level: 9 }).length;
}

function collectChunksFromHtml(html) {
  const urls = new Set();
  const nomoduleUrls = new Set();
  const scriptTagRegex = /<script\b([^>]*)>/gi;
  for (const match of html.matchAll(scriptTagRegex)) {
    const attrs = match[1] ?? "";
    const srcMatch = attrs.match(/\bsrc="(\/_next\/static\/[^"]+\.js)"/i);
    if (!srcMatch) continue;
    if (/\bnomodule\b/i.test(attrs)) {
      nomoduleUrls.add(srcMatch[1]);
    } else {
      urls.add(srcMatch[1]);
    }
  }
  const preloadRegex = /<link[^>]+as="script"[^>]+href="(\/_next\/static\/[^"]+\.js)"/gi;
  for (const match of html.matchAll(preloadRegex)) {
    if (!nomoduleUrls.has(match[1])) urls.add(match[1]);
  }
  return { modern: [...urls], nomodule: [...nomoduleUrls] };
}

function run() {
  if (!fs.existsSync(nextDir)) {
    console.error("Missing .next directory. Run `npm run build` first.");
    process.exit(1);
  }

  let measured = 0;
  let failed = false;

  for (const entry of htmlCandidates) {
    if (!fs.existsSync(entry.file)) continue;
    measured++;
    const html = fs.readFileSync(entry.file, "utf8");
    const { modern: chunks, nomodule } = collectChunksFromHtml(html);

    let totalGzip = 0;
    let totalRaw = 0;
    let nomoduleGzip = 0;
    const rows = [];

    for (const urlPath of chunks) {
      const diskPath = path.join(nextDir, urlPath.replace(/^\/_next\//, ""));
      if (!fs.existsSync(diskPath)) {
        console.warn(`  [warn] Missing chunk on disk: ${diskPath}`);
        continue;
      }
      const raw = fs.statSync(diskPath).size;
      const gz = gzipSize(diskPath);
      totalRaw += raw;
      totalGzip += gz;
      rows.push({ file: path.basename(diskPath), raw, gz });
    }
    for (const urlPath of nomodule) {
      const diskPath = path.join(nextDir, urlPath.replace(/^\/_next\//, ""));
      if (fs.existsSync(diskPath)) nomoduleGzip += gzipSize(diskPath);
    }

    const gzKb = totalGzip / 1024;
    const rawKb = totalRaw / 1024;
    const limitKb = BUDGET_KB[entry.tier];
    const pass = gzKb <= limitKb;
    if (!pass) failed = true;

    console.log(
      `${pass ? "PASS" : "FAIL"}  ${entry.route.padEnd(10)} (${entry.tier})  ${gzKb.toFixed(1)} KB gzip  (${rawKb.toFixed(1)} KB raw)  [budget: ${limitKb} KB, remaining: ${(limitKb - gzKb).toFixed(1)} KB, ${chunks.length} modern scripts, ${(nomoduleGzip / 1024).toFixed(1)} KB nomodule excluded]`,
    );
    for (const r of rows.sort((a, b) => b.gz - a.gz).slice(0, 8)) {
      console.log(`       - ${r.file}: ${(r.gz / 1024).toFixed(1)} KB gzip (${(r.raw / 1024).toFixed(1)} KB raw)`);
    }
  }

  if (measured === 0) {
    // Dynamic routes don't emit prerendered HTML; report build-manifest rootMainFiles fallback.
    const buildManifestPath = path.join(nextDir, "build-manifest.json");
    if (fs.existsSync(buildManifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(buildManifestPath, "utf8"));
      const rootFiles = new Set([...(manifest.rootMainFiles ?? []), ...(manifest.polyfillFiles ?? [])]);
      let gz = 0;
      let raw = 0;
      for (const rel of rootFiles) {
        const diskPath = path.join(nextDir, rel);
        if (!fs.existsSync(diskPath)) continue;
        raw += fs.statSync(diskPath).size;
        gz += gzipSize(diskPath);
      }
      const gzKb = gz / 1024;
      const pass = gzKb <= BUDGET_KB.public;
      console.log(
        `${pass ? "PASS" : "FAIL"}  rootMainFiles baseline: ${gzKb.toFixed(1)} KB gzip (${(raw / 1024).toFixed(1)} KB raw) [budget: ${BUDGET_KB.public} KB]`,
      );
      if (!pass) failed = true;
    } else {
      console.error("No prerendered HTML or build-manifest.json found to measure.");
      process.exit(1);
    }
  }

  if (failed) process.exit(1);
}

run();
