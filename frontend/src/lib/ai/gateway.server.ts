// Server-only AI gateway adapter. Never import this from a route file.
//
// The gateway is expected to speak the OpenAI-compatible chat completions
// protocol. Configure it with server-only environment variables:
//   AI_GATEWAY_URL       e.g. https://gateway.example.com/v1
//   AI_GATEWAY_API_KEY   secret key, never VITE_-prefixed
//   AI_MODEL             e.g. gpt-4o-mini
//
// If any value is missing we fail loudly instead of fabricating output.

import type { z } from "zod";

export class AiGatewayError extends Error {
  readonly code: "not-configured" | "timeout" | "provider" | "invalid-output";
  readonly status: number;

  constructor(code: AiGatewayError["code"], message: string, status = 502) {
    super(message);
    this.name = "AiGatewayError";
    this.code = code;
    this.status = status;
  }
}

export function aiConfiguration(): { url: string; key: string; model: string } | null {
  const rawUrl = process.env["AI_GATEWAY_URL"]?.trim();
  const key = process.env["AI_GATEWAY_API_KEY"]?.trim();
  const model = process.env["AI_MODEL"]?.trim();
  if (!rawUrl || !key || !model) return null;
  const url = rawUrl.endsWith("/chat/completions")
    ? rawUrl
    : `${rawUrl.replace(/\/+$/, "")}/chat/completions`;
  return { url, key, model };
}

function extractJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new AiGatewayError("invalid-output", "The AI response was not valid JSON.");
  }
}

export async function requestStructured<T>(
  schema: z.ZodType<T>,
  system: string,
  user: string,
): Promise<T> {
  const config = aiConfiguration();
  if (!config) {
    throw new AiGatewayError(
      "not-configured",
      "AI is not configured on this server. Set AI_GATEWAY_URL, AI_GATEWAY_API_KEY and AI_MODEL.",
      503,
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  let response: Response;
  try {
    response = await fetch(config.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.key}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiGatewayError("timeout", "The AI gateway timed out. Please try again.", 504);
    }
    throw new AiGatewayError("provider", "The AI gateway is unreachable. Please try again.");
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    // Do not log the provider body: it can echo prompts or keys.
    throw new AiGatewayError("provider", `The AI gateway returned ${response.status}.`, 502);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new AiGatewayError("invalid-output", "The AI gateway returned a non-JSON response.");
  }

  const content = (body as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]
    ?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new AiGatewayError("invalid-output", "The AI gateway returned an empty response.");
  }

  let parsed: unknown;
  try {
    parsed = extractJson(content);
  } catch {
    throw new AiGatewayError("invalid-output", "The AI response could not be parsed.");
  }

  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    throw new AiGatewayError("invalid-output", "The AI response did not match the expected shape.");
  }
  return validated.data;
}
