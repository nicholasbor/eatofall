// The AI call. Only the backend talks to the Claude API, with a key kept in
// Supabase's Edge Function secrets (CLAUDE.md rule 4).

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { AiResult } from "./plan.ts";
import { AiPlan } from "./recipeSchema.ts";

/** Haiku tier (docs/decisions.md, 9 Dec 2026). */
export const MODEL = "claude-haiku-5-5";

/**
 * Returns a writeMeals function for plan.ts.
 * Structured outputs (output_config.format) make the model answer in exactly
 * the AiPlan JSON shape, and .parse() checks it with zod for us.
 */
export function claudeWriter(apiKey: string) {
  const client = new Anthropic({ apiKey });

  return async function writeMeals(system: string, user: string): Promise<AiResult> {
    try {
      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        system,
        messages: [{ role: "user", content: user }],
        output_config: {
          effort: "medium",
          format: zodOutputFormat(AiPlan),
        },
      });

      if (response.stop_reason === "refusal") {
        return { ok: false, error: "the model declined to answer" };
      }
      if (response.stop_reason === "max_tokens") {
        return { ok: false, error: "the answer was cut off; write shorter recipes" };
      }
      if (!response.parsed_output) {
        return { ok: false, error: "the answer was not valid recipe JSON" };
      }
      return { ok: true, plan: response.parsed_output };
    } catch (err) {
      // The SDK already retries network errors and rate limits twice.
      // Anything left is logged for us and reported as a failed attempt.
      if (err instanceof Anthropic.APIError) {
        console.error(`Claude API error ${err.status}: ${err.message}`);
        return { ok: false, error: `AI service error (${err.status ?? "network"})` };
      }
      console.error("Claude call failed:", err);
      return { ok: false, error: "the answer could not be read" };
    }
  };
}
