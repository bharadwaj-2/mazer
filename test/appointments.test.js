import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createApp } from "../server.js";

test("JSON CRUD, unique numbering, exclusive calls, live display and restart recovery", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "clinic-test-"));
  let server, origin;
  const start = async () => {
    server = createApp(dir);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    origin = "http://127.0.0.1:" + server.address().port;
  };
  const stop = async () => {
    if (!server.listening) return;
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  };
  await start();
  t.after(async () => {
    await stop();
    await rm(dir, { recursive: true, force: true });
  });
  async function request(method, url, data, expected = 200) {
    const res = await fetch(origin + "/api/" + url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    const payload = await res.json();
    assert.equal(res.status, expected, JSON.stringify(payload));
    return payload;
  }
  const add = (name) =>
    request("POST", "appointments", { name, mobile: "0000000000" }, 201);
  await request("POST", "appointments", { name: "  ", mobile: "123" }, 400);
  const rows = await Promise.all([
    add("Demo One"),
    add("Demo Two"),
    add("Demo Three"),
  ]);
  const [a, b, c] = rows.map((r) => r.pk).sort((x, y) => x - y);
  assert.deepEqual([a, b, c], [1, 2, 3]);
  await request("PATCH", "appointments/" + a, {
    name: "Updated Demo",
    mobile: "0000000001",
  });
  await request("DELETE", "appointments/" + c);
  assert.equal((await add("Demo Four")).pk, 4);
  await request("POST", "appointments/" + b + "/complete", undefined, 409);
  const stream = await fetch(origin + "/api/events", {
    signal: AbortSignal.timeout(6000),
  });
  const reader = stream.body.getReader();
  async function frame() {
    let text = "";
    while (!text.includes("\n\n")) {
      const item = await reader.read();
      assert.equal(item.done, false);
      text += new TextDecoder().decode(item.value);
    }
    return JSON.parse(
      text
        .split("\n")
        .find((line) => line.startsWith("data: "))
        .slice(6),
    );
  }
  assert.equal((await frame()).waiting, 3);
  await request("POST", "appointments/" + a + "/call");
  const screen = await frame();
  assert.deepEqual(screen.latest, {
    number: a,
    name: "Updated Demo",
    status: "Called",
  });
  assert.ok(!JSON.stringify(screen).includes("0000000001"));
  await reader.cancel();
  await request("POST", "appointments/" + b + "/call", undefined, 409);
  await request("DELETE", "appointments/" + a, undefined, 409);
  await stop();
  await start();
  assert.equal((await request("GET", "display")).latest.number, a);
  await request("POST", "appointments/" + a + "/complete");
  assert.equal((await request("GET", "display")).latest.status, "Completed");
  await request("POST", "appointments/" + b + "/call");
  const file = JSON.parse(
    await readFile(join(dir, "appointments.json"), "utf8"),
  );
  assert.deepEqual(
    file.map((r) => r.status),
    ["Completed", "Called", "Waiting"],
  );
  assert.equal((await request("GET", "appointments")).length, 3);
  await request("POST", "appointments/999/call", undefined, 404);
});
