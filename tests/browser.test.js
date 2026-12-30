// Full check: the screen creates a code, a learner joins with it, and the message reaches the learner.
// Starts a local server that uses the same backend code as Netlify.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { makeHandler } = require("../netlify/functions/api.js");
const root = path.join(__dirname, "..", "public");
const store = {}; const mem = { get: async (k) => store[k] ? JSON.parse(JSON.stringify(store[k])) : null, setJSON: async (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); } };
const handler = makeHandler(() => mem, "TEST-KEY");
const srv = http.createServer(async (req, res) => {
  if (req.url.startsWith("/api")) {
    let body = ""; for await (const c of req) body += c;
    const r = await handler({ httpMethod: req.method, path: req.url, body, headers: { "x-teacher-key": req.headers["x-teacher-key"] } });
    res.writeHead(r.statusCode, r.headers); return res.end(r.body);
  }
  const f = path.join(root, req.url === "/" ? "index.html" : req.url);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "text/plain" }); fs.createReadStream(f).pipe(res);
});
srv.listen(8799, async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept("TEST-KEY"));
  await page.goto("http://127.0.0.1:8799/");
  await page.click('button[data-page="tablet"]');
  await page.click("text=Add New Tab");
  await page.waitForFunction(() => /^[0-8]{6}$/.test(document.getElementById("codeBig")?.textContent || ""));
  const code = await page.textContent("#codeBig");
  console.log("Code on screen:", code, code.includes("9") ? "(HAS A 9 - FAIL)" : "(no 9)");
  if (code.includes("9")) throw new Error("code contains 9");
  // learner joins with that code
  const join = await fetch("http://127.0.0.1:8799/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, name: "Test Learner" }) });
  const { token } = await join.json();
  await page.waitForFunction(() => document.getElementById("tabletCount")?.textContent === "1", null, { timeout: 8000 });
  console.log("Tablets connected on screen: 1");
  // teacher sends a message
  await page.fill("#classMsg", "Open page 4");
  await page.click("text=Send");
  const poll = await (await fetch("http://127.0.0.1:8799/api/poll", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) })).json();
  console.log("Learner received:", poll.messages);
  if (!poll.messages.includes("Open page 4")) throw new Error("message not delivered");
  await page.screenshot({ path: "/home/claude/NexusTeachers/tests/tablet-page.png" });
  console.log("page errors:", errors.length ? errors : "none");
  await browser.close(); srv.close();
  console.log("BROWSER TEST PASSED");
});
