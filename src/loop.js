import { buildSystemPrompt } from "./prompt.js";
import { toolDefinitions, executeTool } from "./tools.js";

// OpenCode Go, OpenAI-compatible chat completions endpoint.
const LLM_BASE_URL = "https://opencode.ai/inference/go/openai/v1";
const LLM_MODEL = "deepseek-v4.1-flash";

const LLM_TIMEOUT_MS = 20_000;
const MAX_ROUNDS = 8;
// Caps a runaway answer. deepseek-v4.1-flash counts its reasoning tokens
// towards max_tokens: a hard multi-tool question used ~410 completion tokens
// (~245 of them reasoning) in testing, so leave plenty of headroom.
const MAX_REPLY_TOKENS = 2000;

const FALLBACK_REPLY = "Just go Berseh Food Centre lah.";
const EMPTY_REPLY = "Uncle blur already. Ask me again.";

/** An error from the LLM endpoint, with its HTTP status when there was one. */
export class LlmError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "LlmError";
    this.status = status;
  }
}

/**
 * Run the agentic loop for one user turn and return Uncle's reply.
 *
 * history is the prior conversation as OpenAI-style {role, content} messages,
 * already validated by parseChatRequest.
 */
export async function runLoop(history, message, env) {
  // If the Places key is missing, Uncle cannot search, so give a safe answer.
  if (!env.GOOGLE_PLACES_API_KEY) {
    console.warn("GOOGLE_PLACES_API_KEY is not set; returning the fallback reply");
    return FALLBACK_REPLY;
  }
  if (!env.OPENCODE_API_KEY) {
    throw new LlmError("OPENCODE_API_KEY is not set");
  }

  const messages = [
    { role: "system", content: buildSystemPrompt() },
    ...history,
    { role: "user", content: message },
  ];

  // One session id per turn, shared by every model call in this loop run,
  // so the OpenCode Go endpoint can route and cache consistently.
  const sessionId = crypto.randomUUID();

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const assistant = await callModel(messages, env, sessionId);
    messages.push(assistant);

    const toolCalls = assistant.tool_calls ?? [];
    if (toolCalls.length === 0) {
      const reply = typeof assistant.content === "string" ? assistant.content.trim() : "";
      return reply || EMPTY_REPLY;
    }

    // Every tool call gets exactly one tool message, even when it fails,
    // so the model can see what went wrong and recover.
    for (const call of toolCalls) {
      const name = call.function?.name;
      console.log(`round ${round}: ${name}`);
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: await runToolCall(name, call.function?.arguments, env),
      });
    }
  }

  return "Uncle tried too many times already. Ask something simpler.";
}

async function runToolCall(name, rawArgs, env) {
  const args = parseArgs(rawArgs);
  if (args.error) {
    return JSON.stringify({ error: args.error });
  }
  try {
    return await executeTool(name, args.value, env);
  } catch (err) {
    console.error(`tool ${name} failed:`, err);
    return JSON.stringify({ error: `${name} failed: ${err.message}` });
  }
}

async function callModel(messages, env, sessionId) {
  let res;
  try {
    res = await fetch(`${LLM_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${env.OPENCODE_API_KEY}`,
        "x-opencode-session": sessionId,
      },
      body: JSON.stringify({
        model: LLM_MODEL,
        messages,
        tools: toolDefinitions,
        max_tokens: MAX_REPLY_TOKENS,
      }),
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });
  } catch (err) {
    throw new LlmError(`LLM request failed: ${err.message}`);
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new LlmError(`LLM returned ${res.status}: ${detail}`, res.status);
  }

  let data;
  try {
    data = await res.json();
  } catch {
    throw new LlmError("LLM returned a body that is not JSON", res.status);
  }

  const message = data?.choices?.[0]?.message;
  if (!message || typeof message !== "object") {
    throw new LlmError("LLM response has no choices[0].message", res.status);
  }
  return toHistoryMessage(message);
}

/**
 * Keep only the fields the next request needs, so provider extras such as
 * reasoning_content are not sent back on every round.
 */
export function toHistoryMessage({ content = null, tool_calls }) {
  const message = { role: "assistant", content };
  if (Array.isArray(tool_calls) && tool_calls.length > 0) {
    message.tool_calls = tool_calls;
  }
  return message;
}

/**
 * Parse a tool call's JSON arguments. Returns { value } or { error }.
 */
export function parseArgs(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return { value: {} };
  }
  if (typeof raw === "object") {
    return Array.isArray(raw) ? { error: "Tool arguments must be a JSON object" } : { value: raw };
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { error: `Tool arguments are not valid JSON: ${String(raw).slice(0, 100)}` };
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return { error: "Tool arguments must be a JSON object" };
  }
  return { value };
}
