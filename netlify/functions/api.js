// Nexus Teachers backend. Runs on Netlify Functions and keeps the class state in Netlify Blobs.
const { getStore } = require("@netlify/blobs");

const CODE_DIGITS = "012345678"; // never 9
const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,X-Teacher-Key",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};
const reply = (status, body) => ({ statusCode: status, headers: HEADERS, body: JSON.stringify(body) });

function newCode(previous) {
  let code;
  do {
    code = Array.from({ length: 6 }, () => CODE_DIGITS[Math.floor(Math.random() * 9)]).join("");
  } while (code === previous);
  return code;
}

function makeHandler(storeFor, teacherKey) {
  return async function handler(event) {
    if (event.httpMethod === "OPTIONS") return reply(204, {});
    const m = (event.path || "").match(/\/(?:api|functions\/api)(\/.*)?$/);
    const route = (m && m[1]) || "/";
    const body = event.body ? JSON.parse(event.body) : {};
    const store = storeFor();
    const load = async () => (await store.get("class", { type: "json" })) || { code: null, locked: false, students: {} };
    const save = (s) => store.setJSON("class", s);
    const isTeacher = () => {
      const key = event.headers["x-teacher-key"] || event.headers["X-Teacher-Key"];
      return Boolean(teacherKey) && key === teacherKey;
    };

    // Learner routes (no teacher key needed; the class code is the secret)
    if (route === "/join" && event.httpMethod === "POST") {
      const s = await load();
      if (!s.code || String(body.code) !== s.code) return reply(403, { error: "Wrong code" });
      const name = String(body.name || "Learner").slice(0, 40);
      const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
      for (const [t, st] of Object.entries(s.students)) if (st.name === name) delete s.students[t];
      s.students[token] = { name, joined: new Date().toISOString(), seen: Date.now(), inbox: [] };
      await save(s);
      return reply(200, { token });
    }
    if (route === "/poll" && event.httpMethod === "POST") {
      const s = await load();
      const st = s.students[body.token];
      if (!st) return reply(403, { error: "Not connected" });
      st.seen = Date.now();
      const messages = st.inbox;
      st.inbox = [];
      await save(s);
      return reply(200, { messages, locked: s.locked });
    }

    // Teacher routes
    if (!teacherKey) return reply(503, { error: "TEACHER_KEY is not set in Netlify." });
    if (!isTeacher()) return reply(403, { error: "Wrong teacher key" });

    if (route === "/state" && event.httpMethod === "GET") {
      const s = await load();
      const now = Date.now();
      return reply(200, {
        code: s.code,
        locked: s.locked,
        students: Object.values(s.students).map((st) => ({
          name: st.name,
          status: now - st.seen < 15000 ? "Online" : "Offline",
          joined: st.joined,
        })),
      });
    }
    if (route === "/code" && event.httpMethod === "POST") {
      const s = await load();
      s.code = newCode(s.code);
      s.students = {};
      await save(s);
      return reply(200, { code: s.code });
    }
    if (route === "/message" && event.httpMethod === "POST") {
      const s = await load();
      const text = String(body.text || "").slice(0, 500);
      if (!text) return reply(400, { error: "Empty message" });
      for (const st of Object.values(s.students)) st.inbox.push(text);
      await save(s);
      return reply(200, { sent: Object.keys(s.students).length });
    }
    if (route === "/lock" && event.httpMethod === "POST") {
      const s = await load();
      s.locked = Boolean(body.locked);
      await save(s);
      return reply(200, { locked: s.locked });
    }
    return reply(404, { error: "Unknown route" });
  };
}

exports.makeHandler = makeHandler;
exports.handler = makeHandler(
  () => getStore({ name: "nexus-class", consistency: "strong" }),
  process.env.TEACHER_KEY
);
