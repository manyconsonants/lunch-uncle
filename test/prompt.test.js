import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSystemPrompt } from "../src/prompt.js";

// 04:30 UTC is 12:30 pm in Singapore, on a Thursday.
const NOON = new Date("2026-12-03T04:30:00Z");

test("buildSystemPrompt states the time in Singapore, not UTC", () => {
  const prompt = buildSystemPrompt(NOON);
  assert.match(prompt, /Thursday/);
  assert.match(prompt, /12:30/);
  assert.match(prompt, /pm/i);
  assert.match(prompt, /Singapore/);
  assert.doesNotMatch(prompt, /04:30/);
});

test("buildSystemPrompt has no random request id", () => {
  const prompt = buildSystemPrompt(NOON);
  assert.doesNotMatch(prompt, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  assert.equal(buildSystemPrompt(NOON), prompt);
});

test("buildSystemPrompt keeps the persona as a stable prefix", () => {
  const a = buildSystemPrompt(NOON);
  const b = buildSystemPrompt(new Date("2027-06-15T10:05:00Z"));
  assert.ok(a.startsWith("You are Lunch Uncle"));
  const prefix = a.slice(0, a.indexOf("Right now"));
  assert.ok(prefix.length > 500);
  assert.ok(b.startsWith(prefix));
});
