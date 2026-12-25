// The AI call, with a fake network: nothing here reaches the real Claude API.

import { assertEquals } from "@std/assert";
import { claudeWriter } from "../claude.ts";

const PLAN = {
  meals: [{
    slot: "lunch",
    name: "Chicken and rice",
    cuisine: "",
    servings: 1,
    ingredients: [{ name: "chicken breast", grams: 150 }],
    steps: ["Grill the chicken."],
    prep_minutes: 20,
  }],
};

/** Runs the writer while every request gets this answer from the "AI". */
async function writeWith(status: number, answer: unknown) {
  const realFetch = globalThis.fetch;
  const realError = console.error;
  const realProcess = Object.getOwnPropertyDescriptor(globalThis, "process")!;
  let requests = 0;
  globalThis.fetch = () => {
    requests++;
    // x-should-retry stops the SDK waiting and trying again, which would only slow the test
    const headers = { "content-type": "application/json", "x-should-retry": "false" };
    return Promise.resolve(new Response(JSON.stringify(answer), { status, headers }));
  };
  // The SDK looks for its settings in the environment, which `deno test` rightly doesn't allow: show it an empty one
  Object.defineProperty(globalThis, "process", { value: { env: {} }, configurable: true, writable: true });
  console.error = () => {}; // the failures here are on purpose
  try {
    return { result: await claudeWriter("not-a-real-key")("system", "user"), requests };
  } finally {
    globalThis.fetch = realFetch;
    console.error = realError;
    Object.defineProperty(globalThis, "process", realProcess);
  }
}

/** A Claude API answer holding this text. */
const message = (text: string, stop_reason = "end_turn") => ({
  id: "msg_test",
  type: "message",
  role: "assistant",
  model: "test",
  content: [{ type: "text", text }],
  stop_reason,
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

Deno.test("a good answer comes back as a plan, from one request", async () => {
  const { result, requests } = await writeWith(200, message(JSON.stringify(PLAN)));
  assertEquals(result, { ok: true, plan: PLAN } as typeof result);
  assertEquals(requests, 1);
});

Deno.test("a refusal is reported, not treated as a plan", async () => {
  const { result } = await writeWith(200, message(JSON.stringify(PLAN), "refusal"));
  assertEquals(result, { ok: false, error: "the model declined to answer" });
});

Deno.test("answers that aren't a plan never get through", async () => {
  const noGrams = { meals: [{ ...PLAN.meals[0], ingredients: [{ name: "chicken breast" }] }] };
  for (const text of ["Here is your plan!", JSON.stringify(noGrams), '{"meals": [{"slot": "lun']) {
    const { result } = await writeWith(200, message(text));
    assertEquals(result.ok, false, text);
  }
});

Deno.test("an API error becomes a failed attempt that says so", async () => {
  const { result } = await writeWith(500, { type: "error", error: { type: "api_error", message: "oops" } });
  assertEquals(result, { ok: false, error: "AI service error (500)" });
});
