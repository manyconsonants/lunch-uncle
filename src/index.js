import ui from "./ui.html";
import { runLoop } from "./loop.js";
import { executeTool } from "./tools.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (request.method === "GET" && pathname === "/") {
      return new Response(ui, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }

    if (request.method === "GET" && pathname === "/weather") {
      return handleWeather(env);
    }

    if (request.method === "POST" && pathname === "/chat") {
      return handleChat(request, env);
    }

    return new Response("Not found", { status: 404 });
  },
};

async function handleChat(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }

  const { history = [], message } = body;
  if (typeof message !== "string" || message.trim() === "") {
    return json({ error: "message is required" }, 400);
  }

  try {
    const reply = await runLoop(history, message, env);
    return json({ reply });
  } catch (err) {
    console.error("chat failed:", err);
    return json({ error: "Uncle cannot think right now, try again later." }, 500);
  }
}

// The page shows the rain forecast on load, without a round trip through the model.
async function handleWeather(env) {
  try {
    const result = JSON.parse(await executeTool("get_rain_forecast", {}, env));
    if (result.error) return json(result, 502);
    return json(result, 200, { "cache-control": "public, max-age=300" });
  } catch (err) {
    console.error("weather failed:", err);
    return json({ error: "Forecast not available" }, 502);
  }
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...extraHeaders },
  });
}
