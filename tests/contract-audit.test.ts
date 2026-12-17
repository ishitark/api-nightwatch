import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createSupportApiServer } from "../src/api.js";
import { runContractAudit } from "../src/contract-audit.js";

const server = createSupportApiServer();
let baseUrl = "";

before(async () => {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not start the test API server.");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("the live support API conforms to every documented OpenAPI response", async () => {
  const audit = await runContractAudit();
  assert.equal(audit.operationsChecked, 3);
  assert.deepEqual(audit.findings, []);
});

test("call summary includes the required nextAction", async () => {
  const response = await fetch(`${baseUrl}/v1/calls/call-demo/summary`);
  assert.equal(response.status, 200);
  const body = await response.json() as { nextAction?: unknown };
  assert.equal(typeof body.nextAction, "string");
  assert.ok(typeof body.nextAction === "string" && body.nextAction.trim().length > 0);
});

test("unknown paths return a not-found response", async () => {
  const response = await fetch(`${baseUrl}/not-a-route`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "not_found");
});
