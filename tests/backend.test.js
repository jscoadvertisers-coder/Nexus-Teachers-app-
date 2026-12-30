// Tests the backend with an in-memory store, so it runs without Netlify.
const assert = require("assert");
const { makeHandler } = require("../netlify/functions/api.js");

function memoryStore() {
  const data = {};
  return {
    get: async (k) => (data[k] === undefined ? null : JSON.parse(JSON.stringify(data[k]))),
    setJSON: async (k, v) => { data[k] = JSON.parse(JSON.stringify(v)); },
  };
}
const store = memoryStore();
const h = makeHandler(() => store, "TEST-KEY");
const call = async (method, path, body, key) =>
  (await h({ httpMethod: method, path, body: body ? JSON.stringify(body) : null,
             headers: key ? { "x-teacher-key": key } : {} }));
const json = (r) => JSON.parse(r.body);

(async () => {
  // teacher routes need the key
  assert.equal((await call("POST", "/api/code", {})).statusCode, 403);
  assert.equal((await call("POST", "/api/code", {}, "wrong")).statusCode, 403);

  // make codes: 6 digits, never 9, and a new one each time
  const codes = new Set();
  for (let i = 0; i < 200; i++) {
    const c = json(await call("POST", "/api/code", {}, "TEST-KEY")).code;
    assert.match(c, /^[0-8]{6}$/, "code must be 6 digits without 9: " + c);
    codes.add(c);
  }
  assert.equal(codes.size > 150, true, "codes should be varied");
  const code = json(await call("POST", "/api/code", {}, "TEST-KEY")).code;

  // wrong code refused, right code joins
  assert.equal((await call("POST", "/api/join", { code: "000000", name: "X" })).statusCode, 403);
  const join = await call("POST", "/api/join", { code, name: "Grace" });
  assert.equal(join.statusCode, 200);
  const token = json(join).token;

  // teacher sends a message and locks the screens
  assert.equal(json(await call("POST", "/api/message", { text: "Hello class" }, "TEST-KEY")).sent, 1);
  assert.equal(json(await call("POST", "/api/lock", { locked: true }, "TEST-KEY")).locked, true);

  // learner polls and gets the message and the lock
  const poll = json(await call("POST", "/api/poll", { token }));
  assert.deepEqual(poll.messages, ["Hello class"]);
  assert.equal(poll.locked, true);
  assert.deepEqual(json(await call("POST", "/api/poll", { token })).messages, []);

  // teacher sees the learner as online
  const st = json(await call("GET", "/api/state", null, "TEST-KEY"));
  assert.equal(st.students.length, 1);
  assert.equal(st.students[0].status, "Online");

  // a new code disconnects old learners
  await call("POST", "/api/code", {}, "TEST-KEY");
  assert.equal((await call("POST", "/api/poll", { token })).statusCode, 403);

  console.log("ALL BACKEND TESTS PASSED");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
