/**
 * Validation for POST /chat bodies. Pure, so it can be tested without a Worker.
 */

export const MAX_MESSAGE_CHARS = 1000;
export const MAX_HISTORY_MESSAGES = 20;
export const MAX_HISTORY_CONTENT_CHARS = 4000;

const HISTORY_ROLES = new Set(["user", "assistant"]);

/**
 * Check a parsed /chat body. Returns { history, message } or { error }.
 *
 * Only plain user and assistant text turns are accepted in history, so a
 * client cannot inject system prompts or fake tool results. History is
 * trimmed to the most recent MAX_HISTORY_MESSAGES turns to bound cost.
 */
export function parseChatRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Body must be a JSON object" };
  }

  const { history = [], message } = body;

  if (typeof message !== "string" || message.trim() === "") {
    return { error: "message is required" };
  }
  if (message.length > MAX_MESSAGE_CHARS) {
    return { error: `message must be at most ${MAX_MESSAGE_CHARS} characters` };
  }

  if (!Array.isArray(history)) {
    return { error: "history must be an array" };
  }
  for (const entry of history) {
    if (
      entry === null ||
      typeof entry !== "object" ||
      !HISTORY_ROLES.has(entry.role) ||
      typeof entry.content !== "string" ||
      entry.content.length > MAX_HISTORY_CONTENT_CHARS
    ) {
      return { error: "history entries must be user or assistant text messages" };
    }
  }

  return {
    message,
    history: history
      .slice(-MAX_HISTORY_MESSAGES)
      .map(({ role, content }) => ({ role, content })),
  };
}
