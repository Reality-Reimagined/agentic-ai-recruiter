import { db } from "@/db";
import { workspace, jobs, applications, activities, runs, documents } from "@/db/schema";
import { eq, desc, and, lt } from "drizzle-orm";
import { defaultProfile, defaultPreferences, sampleJobs } from "./sample-data";
import { getConnections } from "./integrations";
import { normalizeProfile } from "./geography";
import type { AgentName, Workspace } from "./types";

export async function ensureWorkspace() {
  const [existing] = await db.select().from(workspace).limit(1);
  if (existing) return;
  await db.transaction(async (tx) => {
    const inserted = await tx.insert(workspace).values({ id: 1, profile: defaultProfile, preferences: defaultPreferences }).onConflictDoNothing().returning();
    if (!inserted.length) return;
    await tx.insert(jobs).values(sampleJobs.map(j => ({ ...j, createdAt: new Date(j.createdAt) }))).onConflictDoNothing();
    await tx.insert(applications).values([
      { id: "demo-app-notion", jobId: "demo-notion", status: "review", coverLetter: "Dear Notion team,\n\nI am writing to apply for the Product Designer, Core role. My work in product design, prototyping, and design systems is a strong match for collaborative tools that help people think.\n\nI would welcome the chance to share work that shows how I turn complex workflows into calm, useful product experiences.\n\nThank you for your consideration.\n\nAlex Morgan", tailoredResume: "Alex Morgan\nProduct Designer · San Francisco, CA\n\nSUMMARY\nProduct designer with 5 years of experience making collaborative software feel simple. Strong in Figma, prototyping, and design systems.\n\nSKILLS\nProduct design · Figma · Design systems · Prototyping · UX research\n\nEXPERIENCE\nProduct Designer · Example Studio · 2021–present\nDesigned end-to-end web experiences with product and engineering. Contributed to a shared design system and facilitated user research." },
      { id: "demo-app-stripe", jobId: "demo-stripe", status: "review", coverLetter: "Dear Stripe team,\n\nI am interested in the Product Designer, Payments role. I enjoy turning complex financial workflows into clear, accessible experiences and would like to bring that focus to Payments.\n\nThank you for your time.\n\nAlex Morgan", tailoredResume: "Alex Morgan\nProduct Designer · San Francisco, CA\n\nSUMMARY\nProduct designer focused on complex product surfaces, design systems, and clear user journeys in high-stakes workflows.\n\nSKILLS\nProduct design · Design systems · Prototyping · Figma\n\nEXPERIENCE\nProduct Designer · Example Studio · 2021–present\nDesigned end-to-end web experiences with product and engineering teams." },
      { id: "demo-app-figma", jobId: "demo-figma", status: "applied", notes: "Example pipeline entry. No application was actually submitted." },
      { id: "demo-app-vercel", jobId: "demo-vercel", status: "interview", notes: "Example interview stage. No interview is scheduled." },
    ]).onConflictDoNothing();
    const examples = [
      { agent: "discovery", title: "A few great possibilities", detail: "8 example opportunities are ready to explore.", status: "success" },
      { agent: "matching", title: "Your kind of opportunity", detail: "Linear is a 98% match for the example profile.", status: "success" },
      { agent: "application", title: "A little head start", detail: "Example resume and cover letter drafts are ready for your review.", status: "info" },
      { agent: "outreach", title: "Keep the conversation going", detail: "Set follow-up reminders in your application pipeline.", status: "info" },
    ];
    await tx.insert(activities).values(examples.map((a, i) => ({ ...a, id: `demo-activity-${i}`, demo: true, createdAt: new Date(Date.now() - i * 900000) }))).onConflictDoNothing();
    await tx.insert(documents).values({ id: "demo-resume", name: "Alex Morgan · Master resume", kind: "resume", content: defaultProfile.resume, demo: true }).onConflictDoNothing();
  });
}

export async function logActivity(agent: AgentName, title: string, detail = "", runId?: string, status = "info") {
  await db.insert(activities).values({ id: crypto.randomUUID(), agent, title, detail, runId: runId ?? null, status });
}

export async function getWorkspace(): Promise<Workspace> {
  await ensureWorkspace();
  await db.update(runs).set({ status: "failed", summary: "This run timed out. Please try again.", updatedAt: new Date() })
    .where(and(eq(runs.status, "running"), lt(runs.updatedAt, new Date(Date.now() - 12 * 60000))));
  const [[config], allJobs, allApplications, allActivities, allRuns, allDocuments] = await Promise.all([
    db.select().from(workspace).where(eq(workspace.id, 1)),
    db.select().from(jobs).orderBy(desc(jobs.score), desc(jobs.createdAt)).limit(500),
    db.select().from(applications).orderBy(desc(applications.updatedAt)),
    db.select().from(activities).orderBy(desc(activities.createdAt)).limit(100),
    db.select().from(runs).orderBy(desc(runs.createdAt)).limit(30),
    db.select().from(documents).orderBy(desc(documents.createdAt)),
  ]);
  const preferences = { ...config.preferences, autoMarkApplied: config.preferences.autoMarkApplied ?? false };
  return JSON.parse(JSON.stringify({ profile: normalizeProfile(config.profile), preferences, jobs: allJobs,
    applications: allApplications, activities: allActivities, runs: allRuns, documents: allDocuments, connections: getConnections() })) as Workspace;
}
