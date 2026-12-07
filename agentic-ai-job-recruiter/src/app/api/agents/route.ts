import { NextResponse, after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { runs, jobs, workspace } from "@/db/schema";
import { eq, sql, and, gt, lt } from "drizzle-orm";
import { ensureWorkspace } from "@/lib/store";
import { executeRun } from "@/lib/agents";
import { requireJobBrief } from "@/lib/job-brief";
import { getKey } from "@/lib/integrations";
import { checkOrigin, apiError } from "@/lib/api";
export const maxDuration = 600;
const input = z.object({ kind: z.enum(["search", "draft", "outreach", "interview"]), jobId: z.string().max(250).optional() });
export async function POST(request: Request) {
  try {
    checkOrigin(request); const data = input.parse(await request.json()); await ensureWorkspace();
    const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
    if (data.kind !== "search") {
      if (!data.jobId) throw new Error("Choose a job for this task.");
      const [job] = await db.select().from(jobs).where(eq(jobs.id, data.jobId)); if (!job) throw new Error("Job not found.");
      requireJobBrief(job);
      if (data.kind === "draft" && !config.preferences.enabledAgents.application) throw new Error("Enable the Application Agent in Agent workspace first.");
      if ((data.kind === "outreach" || data.kind === "interview") && !config.preferences.enabledAgents.outreach) throw new Error("Enable the Outreach Agent in Agent workspace first.");
    } else if (!config.preferences.enabledAgents.discovery && !config.preferences.enabledAgents.matching) throw new Error("Enable Discovery or Matching in Agent workspace first.");
    const id = crypto.randomUUID();
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(816292)`);
      await tx.update(runs).set({ status: "failed", summary: "Run timed out. Please retry.", updatedAt: new Date() }).where(and(eq(runs.status, "running"), lt(runs.updatedAt, new Date(Date.now() - 12 * 60000))));
      const existing = await tx.select().from(runs).where(and(eq(runs.status, "running"), gt(runs.updatedAt, new Date(Date.now() - 12 * 60000)))).limit(1);
      if (existing.length) throw new Error("Your team is already working. Wait for the current run or stop it from Agent workspace.");
      await tx.insert(runs).values({ id, kind: data.kind, status: "running", mode: getKey("nvidia") ? "nemotron" : "local" });
    });
    after(async () => { await executeRun(id, data.kind, data.jobId); });
    return NextResponse.json({ id, status: "running" }, { status: 202 });
  } catch (error) { return apiError(error); }
}
