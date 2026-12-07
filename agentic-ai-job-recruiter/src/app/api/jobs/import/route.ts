import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { workspace } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureWorkspace, logActivity } from "@/lib/store";
import { importJob } from "@/lib/discovery";
import { persistJobs } from "@/lib/agents";
import { checkOrigin, apiError } from "@/lib/api";
export const maxDuration = 60;
export async function POST(request: Request) {
  try {
    checkOrigin(request); await ensureWorkspace(); const { url } = z.object({ url: z.url().max(2000) }).parse(await request.json());
    const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
    const job = await importJob(url, config.profile); await persistJobs([job]);
    await logActivity("discovery", `${job.company}: opportunity added`, `Imported ${job.title} from ${job.source}. The initial match score is a local keyword estimate.`, undefined, "success");
    return NextResponse.json({ job });
  } catch (error) { return apiError(error); }
}
