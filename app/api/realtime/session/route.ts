import { buildRealtimeSession } from "../../../../lib/liveProtocol.mjs";

export const runtime = "edge";

const jsonHeaders = {
  "Cache-Control": "no-store, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
};

async function safetyIdentifier(request: Request) {
  const source = `${request.headers.get("cf-connecting-ip") ?? "local"}|${request.headers.get("user-agent") ?? "unknown"}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return `mpc_${Array.from(new Uint8Array(digest)).slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({
      code: "live_not_configured",
      error: "LIVE пока не настроен: добавьте OPENAI_API_KEY в защищённые настройки сайта.",
    }), { status: 503, headers: jsonHeaders });
  }

  try {
    const response = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "OpenAI-Safety-Identifier": await safetyIdentifier(request),
      },
      body: JSON.stringify({
        expires_after: { anchor: "created_at", seconds: 600 },
        session: buildRealtimeSession(),
      }),
    });

    if (!response.ok) {
      console.error("Realtime client secret request failed", response.status);
      return new Response(JSON.stringify({
        code: "live_session_failed",
        error: "Не удалось начать LIVE-сессию. Попробуйте ещё раз.",
      }), { status: 502, headers: jsonHeaders });
    }

    const secret = await response.json() as { value?: string; expires_at?: number };
    if (!secret.value) {
      throw new Error("Realtime API did not return a client secret");
    }

    return new Response(JSON.stringify({ value: secret.value, expiresAt: secret.expires_at }), {
      status: 200,
      headers: jsonHeaders,
    });
  } catch (error) {
    console.error("Realtime session error", error instanceof Error ? error.message : "unknown");
    return new Response(JSON.stringify({
      code: "live_session_failed",
      error: "Соединение с LIVE временно недоступно. Попробуйте ещё раз.",
    }), { status: 502, headers: jsonHeaders });
  }
}
