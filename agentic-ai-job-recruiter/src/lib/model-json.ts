import { jsonrepair } from "jsonrepair";
import type { ZodType } from "zod";

function extractObject(raw: string) {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "").trim();
  const start = text.indexOf("{");
  if (start < 0) throw new Error("no-object");
  let depth = 0; let inString = false; let escaped = false; let end = -1;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) { if (escaped) escaped = false; else if (char === "\\") escaped = true; else if (char === '"') inString = false; continue; }
    if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) { end = i + 1; break; }
  }
  return text.slice(start, end > start ? end : text.length);
}
export function parseModelJson<T>(raw: string | null | undefined, schema: ZodType<T>, label: string): T {
  if (!raw?.trim()) throw new Error(`${label} was empty. A job-specific local fallback will be used.`);
  if (raw.length > 200000) throw new Error(`${label} exceeded the safe structured-output size. A job-specific local fallback will be used.`);
  const candidate = extractObject(raw);
  try { return schema.parse(JSON.parse(candidate)); }
  catch {
    try { return schema.parse(JSON.parse(jsonrepair(candidate))); }
    catch { throw new Error(`${label} returned incomplete structured data. A job-specific local fallback will be used.`); }
  }
}
export function modelFallbackReason(error: unknown) {
  const message = error instanceof Error ? error.message : "Model response unavailable.";
  if (/timeout|abort|timed out/i.test(message)) return "Nemotron took longer than the response window; this role-specific draft was built locally from verified source material.";
  if (/429|rate limit/i.test(message)) return "Nemotron is rate-limited; this role-specific draft was built locally from verified source material.";
  if (/401|403|api key|access/i.test(message)) return "Nemotron access could not be verified; this role-specific draft was built locally from verified source material.";
  return "Nemotron returned incomplete structured output; this role-specific draft was built locally from verified source material.";
}
