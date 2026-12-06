// Opens tests/filters.html in headless Chrome, waits for the report, prints it.
// No dependencies: needs Node 22+ (built-in WebSocket) and Chrome/Chromium.
//   node tools/run-tests.mjs            (CHROME=/path/to/chrome to override)
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);
const chrome = candidates.find((c) => existsSync(c));
if (!chrome) {
  console.error("Chrome not found. Set CHROME=/path/to/chrome");
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), "softy-test-"));
const proc = spawn(chrome, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run",
  "--disable-dev-shm-usage", "--allow-file-access-from-files", "--remote-debugging-port=0",
  `--user-data-dir=${profile}`, "about:blank"
], { stdio: ["ignore", "ignore", "pipe"] });

// Chrome announces its debugging port on stderr ("DevTools listening on ws://…").
let stderr = "";
proc.stderr.on("data", (d) => { stderr += d; });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let exitCode = 1;

try {
  let port;
  for (let i = 0; i < 300 && !port; i++) { // up to 30 s on slow CI machines
    await sleep(100);
    port = stderr.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//)?.[1];
    if (!port) {
      try { port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {}
    }
  }
  if (!port) throw new Error("Chrome did not start. Chrome said:\n" + stderr.slice(-2000));

  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(pages.find((p) => p.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
  };
  const send = (method, params = {}) => new Promise((r) => {
    pending.set(++id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true }))?.result?.value;

  await send("Page.navigate", { url: pathToFileURL(join(root, "tests/filters.html")).href });

  let report = "";
  for (let i = 0; i < 600; i++) { // up to 60 s
    await sleep(100);
    report = (await evaluate('document.getElementById("out")?.textContent || ""')) || "";
    if (report.includes("RESULT:")) break;
  }
  console.log(report || "No report (timed out)");
  exitCode = report.includes("RESULT: PASS") ? 0 : 1;
  ws.close();
} catch (e) {
  console.error(e);
} finally {
  proc.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  process.exit(exitCode);
}
