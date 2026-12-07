import { NextResponse } from "next/server";
import { ZodError } from "zod";
export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site") throw new Error("Cross-origin requests are not allowed.");
  if (!origin) return;
  // Next's internal request URL can use 0.0.0.0 behind the platform proxy.
  // Compare the browser origin with the externally routed Host instead.
  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || new URL(request.url).host).split(",")[0].trim().toLowerCase();
  const source = new URL(origin);
  if (!["https:", "http:"].includes(source.protocol) || source.host.toLowerCase() !== host) throw new Error("Cross-origin requests are not allowed.");
}
export function apiError(error: unknown) {
  if (error instanceof ZodError) return NextResponse.json({ error: error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  console.error("Scout request:", error instanceof Error ? error.message : "Unknown error");
  const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
  const safe = /relation |connect ECONN|password authentication|select .* from|insert into/i.test(message) ? "The workspace is temporarily unavailable. Please refresh in a moment." : message;
  return NextResponse.json({ error: safe }, { status: 400 });
}
