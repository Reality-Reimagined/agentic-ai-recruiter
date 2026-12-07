import { NextResponse } from "next/server";
import { z } from "zod";
import { browserAccount, connectProvider, disconnectProvider, getConnections } from "@/lib/integrations";
import { checkOrigin, apiError } from "@/lib/api";
export const maxDuration = 90;
export async function GET(request: Request) {
  try {
    checkOrigin(request);
    const provider = new URL(request.url).searchParams.get("provider");
    if (provider !== "browser") throw new Error("Only the Browser Use account status can be queried.");
    const account = await browserAccount();
    return NextResponse.json({ ok: true, account });
  } catch (error) { return apiError(error); }
}
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const data = z.object({ provider: z.enum(["nvidia", "browser"]), key: z.string().trim().min(10).max(500) }).parse(await request.json());
    await connectProvider(data.provider, data.key);
    return NextResponse.json({ ok: true, connections: getConnections() });
  } catch (error) { return apiError(error); }
}
export async function DELETE(request: Request) {
  try {
    checkOrigin(request); const data = z.object({ provider: z.enum(["nvidia", "browser"]) }).parse(await request.json());
    disconnectProvider(data.provider); return NextResponse.json({ ok: true, connections: getConnections() });
  } catch (error) { return apiError(error); }
}
