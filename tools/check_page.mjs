// page를 headless Chrome으로 열어 JS 오류 · console 오류를 모으고, 폭별 screenshot을 찍는다
// Open pages in headless Chrome, collect JS exceptions and console errors, and take screenshots at several widths
// 실행 / run: node tools/check_page.mjs <out_dir> <page.html> [page2.html ...]   (폭 / widths 1024, 820, 390)
//   결과: 오류가 없으면 "OK <page>", 있으면 "ERR <page> ..." 줄, 그리고 <out_dir>/<page>-<width>.png
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, basename } from "node:path";

const [outDir, ...pages] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const PORT = 9300 + Math.floor(Math.random() * 400);
const prof = resolve(outDir, ".chrome-prof");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs = [];
for (let i = 0; i < 80 && !tabs.length; i++) { await sleep(150); try { tabs = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).filter((x) => x.type === "page"); } catch (e) { /* 아직 / not yet */ } }
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const wait = new Map(); let errs = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
  else if (m.method === "Runtime.exceptionThrown") errs.push("EXC " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300));
  else if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning")) errs.push(m.params.type + " " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
  else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errs.push("LOG " + m.params.entry.text.slice(0, 300) + " " + (m.params.entry.url || ""));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Runtime.enable"); await send("Log.enable"); await send("Page.enable");
let bad = 0;
for (const p of pages) {
  for (const w of [1024, 820, 390]) {
    errs = [];
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
    await send("Page.navigate", { url: "file://" + resolve(p) });
    await sleep(2500);
    // 그림 상자 중 '오류'나 'missing' 글자가 있는지 / any figure box showing an error or 'missing'
    const r = await send("Runtime.evaluate", { expression: `JSON.stringify({figs: document.querySelectorAll('[data-fig]').length, broken: [...document.querySelectorAll('[data-fig]')].filter(e => /Figure error|missing/.test(e.textContent)).map(e => e.dataset.fig), h: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth > window.innerWidth + 1})`, returnByValue: true });
    const info = JSON.parse(r.result.result.value);
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(info.h, 16000), deviceScaleFactor: 1, mobile: w < 500 });
    await sleep(600);
    const shot = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(resolve(outDir, `${basename(p, ".html")}-${w}.png`), Buffer.from(shot.result.data, "base64"));
    const problems = [...errs, ...info.broken.map((b) => "broken figure " + b), ...(info.overflowX ? ["horizontal overflow"] : [])];
    if (problems.length) { bad++; console.log(`ERR ${p} @${w}: ${problems.join(" | ")}`); } else console.log(`OK ${p} @${w} (figures ${info.figs})`);
  }
}
ws.close(); chrome.kill(); process.exit(bad ? 1 : 0);
