import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs, toHistoryMessage } from "../src/loop.js";

test("parseArgs parses a JSON object string", () => {
  assert.deepEqual(parseArgs('{"query":"laksa","open_now":true}'), {
    value: { query: "laksa", open_now: true },
  });
});

test("parseArgs treats missing arguments as an empty object", () => {
  for (const raw of [undefined, null, ""]) {
    assert.deepEqual(parseArgs(raw), { value: {} });
  }
});

test("parseArgs passes an already-parsed object through", () => {
  assert.deepEqual(parseArgs({ stop_code: "07371" }), { value: { stop_code: "07371" } });
});

test("parseArgs returns an error for invalid JSON or a non-object", () => {
  for (const raw of ['{"query":', "null", "[1,2]", '"laksa"', "42", [1]]) {
    const result = parseArgs(raw);
    assert.ok(result.error, `no error for ${JSON.stringify(raw)}`);
    assert.equal(result.value, undefined);
  }
});

test("toHistoryMessage drops provider extras such as reasoning_content", () => {
  const calls = [{ id: "c1", type: "function", function: { name: "get_rain_forecast", arguments: "{}" } }];
  assert.deepEqual(
    toHistoryMessage({ role: "assistant", content: null, reasoning_content: "long thoughts", tool_calls: calls }),
    { role: "assistant", content: null, tool_calls: calls },
  );
});

test("toHistoryMessage omits empty tool_calls and defaults content to null", () => {
  assert.deepEqual(toHistoryMessage({ content: "Go Berseh lah.", tool_calls: [] }), {
    role: "assistant",
    content: "Go Berseh lah.",
  });
  assert.deepEqual(toHistoryMessage({}), { role: "assistant", content: null });
});
