import assert from "node:assert/strict";
import test from "node:test";
import {
  withModelFallbacks,
  type ModelProvider,
  type ModelRequest,
  type ModelResponse
} from "@future-agi/omega-core";

function quotaError(): Error & { status: number } {
  return Object.assign(new Error("provider quota exceeded"), { status: 429 });
}

function request(): ModelRequest {
  return {
    agent: { id: "test-agent", name: "Test Agent", model: "primary", instructions: "test" },
    messages: [],
    tools: [],
    modalities: ["text"]
  } as unknown as ModelRequest;
}

test("provider fallback moves to the next model after a typed quota error", async () => {
  const attempts: string[] = [];
  const transitions: Array<{ from: string; to: string; attempt: number }> = [];
  const primary: ModelProvider = {
    id: "google:gemini-test",
    supports: ["text"],
    async generate() {
      attempts.push("primary");
      throw quotaError();
    }
  };
  const fallback: ModelProvider = {
    id: "openrouter:gemma-test",
    supports: ["text"],
    async generate(): Promise<ModelResponse> {
      attempts.push("fallback");
      return { content: "fallback response" };
    }
  };
  const provider = withModelFallbacks(primary, [fallback], {
    onFallback: ({ from, to, attempt }) => transitions.push({ from, to, attempt })
  });

  const result = await provider.generate(request());

  assert.equal(result.content, "fallback response");
  assert.deepEqual(attempts, ["primary", "fallback"]);
  assert.deepEqual(transitions, [{ from: "google:gemini-test", to: "openrouter:gemma-test", attempt: 1 }]);
});

test("provider fallback does not hide a non-transient request error", async () => {
  let fallbackCalls = 0;
  const primary: ModelProvider = {
    id: "google:gemini-test",
    supports: ["text"],
    async generate() {
      throw Object.assign(new Error("bad request"), { status: 400 });
    }
  };
  const fallback: ModelProvider = {
    id: "openrouter:gemma-test",
    supports: ["text"],
    async generate(): Promise<ModelResponse> {
      fallbackCalls += 1;
      return { content: "must not be used" };
    }
  };
  const provider = withModelFallbacks(primary, [fallback]);

  await assert.rejects(provider.generate(request()), /bad request/);
  assert.equal(fallbackCalls, 0);
});
