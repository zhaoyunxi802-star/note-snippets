// Offline fixture. Pass the installed application resource archive and a Chromium executable.
// Only the distribution stylesheet and bundled typesetter are read. Never use a live browser profile.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { execFileSync } = require("node:child_process");
const { buildSync } = require("esbuild");
const [archive, chrome] = process.argv.slice(2);
if (!archive || !chrome)
  throw Error("node qa/layout.cjs <obsidian.asar> <chromium>");
const root = path.resolve(__dirname, "..");
const base = path.join(__dirname, "node_modules");
fs.mkdirSync(base, { recursive: true });
const tmp = fs.mkdtempSync(path.join(base, "ns-layout-"));
function assets() {
  const file = fs.readFileSync(archive);
  const start = 8 + file.readUInt32LE(4);
  const index = JSON.parse(
    file.subarray(16, 16 + file.readUInt32LE(12)).toString(),
  );
  function copy(name) {
    const item = name.split("/").reduce((d, p) => d.files[p], index);
    const out = path.join(tmp, name);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(
      out,
      file.subarray(
        start + Number(item.offset),
        start + Number(item.offset) + item.size,
      ),
    );
  }
  copy("app.css");
  copy("lib/mathjax/obsidian-mathjax.js");
  const fonts = "lib/mathjax/tex-font/chtml/woff2";
  const dir = fonts.split("/").reduce((d, p) => d.files[p], index);
  for (const f of Object.keys(dir.files))
    if (/^[\w.-]+\.woff2$/.test(f)) copy(fonts + "/" + f);
}
try {
  assets();
  fs.copyFileSync(path.join(root, "styles.css"), path.join(tmp, "plugin.css"));
  fs.writeFileSync(
    path.join(tmp, "stub.js"),
    "exports.Modal=exports.FuzzySuggestModal=class {};exports.setIcon=()=>{};exports.getLanguage=()=>globalThis.locale",
  );
  buildSync({
    entryPoints: [path.join(__dirname, "layout-browser.cjs")],
    bundle: true,
    alias: { obsidian: path.join(tmp, "stub.js") },
    outfile: path.join(tmp, "check.js"),
  });
  fs.writeFileSync(
    path.join(tmp, "index.html"),
    '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src file: data: about: \'unsafe-inline\';connect-src \'none\';worker-src blob:"><body><pre id="result">waiting</pre><script src="check.js"></script>',
  );
  const html = execFileSync(
    chrome,
    [
      "--headless",
      "--user-data-dir=" + path.join(tmp, "profile"),
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-sync",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-gpu",
      "--host-resolver-rules=MAP * ~NOTFOUND",
      "--virtual-time-budget=15000",
      "--dump-dom",
      pathToFileURL(path.join(tmp, "index.html")).href,
    ],
    {
      encoding: "utf8",
      windowsHide: true,
      timeout: 45000,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const result = html.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];
  console.log(result);
  if (!result?.endsWith("PASS")) process.exitCode = 1;
} catch (err) {
  console.error(err.message.slice(0, 400), err.stderr?.slice(-230));
  process.exitCode = 1;
} finally {
  if (path.dirname(tmp) === base && path.basename(tmp).startsWith("ns-layout-"))
    fs.rmSync(tmp, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 300,
    });
}
