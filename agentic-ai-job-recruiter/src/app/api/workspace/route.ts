import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { workspace, jobs, applications, documents, activities, runs } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { ensureWorkspace, getWorkspace, logActivity } from "@/lib/store";
import { checkOrigin, apiError } from "@/lib/api";
import { documentIssues } from "@/lib/documents";
import { jobFingerprint } from "@/lib/job-brief";
import { COUNTRIES, TN_PROFESSIONS } from "@/lib/geography";
export const dynamic = "force-dynamic";
const profileSchema = z.object({
  name: z.string().trim().min(1).max(100), email: z.union([z.email(), z.literal("")]), phone: z.string().max(40).nullish(), headline: z.string().max(150), location: z.string().max(150),
  targetRoles: z.string().min(2).max(500), skills: z.string().max(2000), resume: z.string().max(35000), portfolio: z.union([z.url().refine(v => v.startsWith("https://"), "Use an HTTPS URL"), z.literal("")]), linkedin: z.union([z.url().refine(v => v.startsWith("https://"), "Use an HTTPS URL"), z.literal("")]).nullish(),
  salaryMin: z.number().min(0).max(10000000), salaryMax: z.number().min(0).max(10000000), workStyle: z.string().max(100), experience: z.string().max(100),
  achievements: z.string().max(16000).optional(), residenceCountry: z.string().max(15).optional(),
  citizenship: z.enum(["unspecified", "CA", "MX", "US", "other"]).optional(),
  targetCountries: z.array(z.string().refine(code => COUNTRIES.some(c => c.code === code), "Choose a supported country")).max(15).optional(),
  targetLocations: z.string().max(500).optional(), excludeUS: z.boolean().optional(), considerTN: z.boolean().optional(), includeUnknownLocations: z.boolean().optional(),
  salaryCurrency: z.enum(["USD", "CAD", "GBP", "EUR", "AUD", "NZD", "MXN", "INR", "SGD"]).optional(),
  tnProfession: z.string().refine(value => !value || TN_PROFESSIONS.includes(value), "Choose a listed review category").optional(),
}).refine(p => p.salaryMax >= p.salaryMin, { message: "Maximum salary must be at least the minimum", path: ["salaryMax"] });
const prefsSchema = z.object({
  boards: z.array(z.object({ provider: z.enum(["greenhouse", "lever", "ashby"]), slug: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/) })).min(1).max(30),
  autoDraft: z.boolean(), autoMarkApplied: z.boolean().nullish(), minMatch: z.number().int().min(0).max(99), remoteOnly: z.boolean(),
  enabledAgents: z.object({ discovery: z.boolean(), matching: z.boolean(), application: z.boolean(), outreach: z.boolean() }),
});
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("profile"), profile: profileSchema }),
  z.object({ action: z.literal("preferences"), preferences: prefsSchema }),
  z.object({ action: z.literal("job"), id: z.string().max(250), saved: z.boolean().optional(), hidden: z.boolean().optional() }),
  z.object({ action: z.literal("application"), id: z.string(), status: z.enum(["draft", "review", "approved", "applied", "interview", "offer", "rejected"]).optional(), coverLetter: z.string().max(35000).optional(), tailoredResume: z.string().max(35000).optional(), notes: z.string().max(10000).optional(), followUpDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional() }),
  z.object({ action: z.literal("document"), id: z.string().optional(), name: z.string().min(1).max(200), kind: z.enum(["resume", "cover_letter", "outreach", "interview", "notes"]), content: z.string().min(1).max(50000) }),
  z.object({ action: z.literal("deleteDocument"), id: z.string() }),
  z.object({ action: z.literal("clearDemo") }),
  z.object({ action: z.literal("cancelRun"), id: z.string() }),
]);
export async function GET() { try { return NextResponse.json(await getWorkspace(), { headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate" } }); } catch (error) { return apiError(error); } }
export async function PATCH(request: Request) {
  try {
    checkOrigin(request); await ensureWorkspace(); const data = actionSchema.parse(await request.json());
    if (data.action === "profile") {
      const [current] = await db.select().from(workspace).where(eq(workspace.id, 1));
      await db.update(workspace).set({ profile: { ...current.profile, ...data.profile, phone: data.profile.phone ?? current.profile.phone ?? "", linkedin: data.profile.linkedin ?? current.profile.linkedin ?? "" } }).where(eq(workspace.id, 1));
      await logActivity("orchestrator", "Your story, updated", "Your candidate profile and search preferences have been saved.");
    } else if (data.action === "preferences") {
      const boards = [...new Map(data.preferences.boards.map(board => [`${board.provider}:${board.slug}`, board])).values()];
      await db.update(workspace).set({ preferences: { ...data.preferences, boards, autoMarkApplied: data.preferences.autoMarkApplied ?? false } }).where(eq(workspace.id, 1));
    } else if (data.action === "job") {
      const values = { ...(data.saved !== undefined ? { saved: data.saved } : {}), ...(data.hidden !== undefined ? { hidden: data.hidden } : {}) };
      if (!Object.keys(values).length) throw new Error("No job changes were provided.");
      const changed = await db.update(jobs).set(values).where(eq(jobs.id, data.id)).returning({ id: jobs.id });
      if (!changed.length) throw new Error("Job not found.");
    } else if (data.action === "application") {
      const { action: _action, id, ...values } = data;
      const [existing] = await db.select().from(applications).where(eq(applications.id, id));
      if (!existing) throw new Error("Application not found.");
      const documentsChanged = (data.coverLetter !== undefined && data.coverLetter !== existing.coverLetter) || (data.tailoredResume !== undefined && data.tailoredResume !== existing.tailoredResume);
      if (documentsChanged && existing.browserTaskId && !["finished", "stopped", "failed"].includes(existing.browserStatus || "")) throw new Error("A browser task is using this version. Finish or stop that task before changing the documents.");
      const nextStatus = documentsChanged && existing.status === "approved" ? "review" : data.status || existing.status;
      if (nextStatus === "approved") {
        const resume = data.tailoredResume ?? existing.tailoredResume; const letter = data.coverLetter ?? existing.coverLetter;
        if (!resume.trim() || !letter.trim()) throw new Error("Review both the tailored resume and cover letter before approving.");
        const [currentJob] = await db.select().from(jobs).where(eq(jobs.id, existing.jobId));
        // Example-labeled demo applications stay explorable; live applications must not carry sample or placeholder content.
        const allIssues = [...documentIssues(resume), ...documentIssues(letter)].filter(message => !message.startsWith("This is a long"));
        const isDemoJob = currentJob?.demo ?? false;
        const issues = isDemoJob ? allIssues.filter(message => !/example experience|placeholder contact details/.test(message)) : allIssues;
        if (issues.length) throw new Error(issues[0]);
        if (existing.tailoring) {
          const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
          const [currentJob] = await db.select().from(jobs).where(eq(jobs.id, existing.jobId));
          if (existing.tailoring.jobBrief && currentJob && existing.tailoring.jobBrief.fingerprint !== jobFingerprint(currentJob)) throw new Error("The job posting has changed. Regenerate your resume and letter using the current role requirements before approving.");
          if (existing.tailoring.sourceResume !== config.profile.resume || existing.tailoring.sourceAchievements !== (config.profile.achievements || "")) throw new Error("Your master resume or achievement bank changed. Regenerate this application from the latest source before approving.");
        }
      }
      await db.update(applications).set({ ...values, status: nextStatus, updatedAt: new Date() }).where(eq(applications.id, id));
      if (nextStatus !== existing.status) await logActivity("application", `Application moved to ${nextStatus}`, nextStatus === "applied" ? "Manually marked as applied by you. Scout has not independently verified submission." : documentsChanged && existing.status === "approved" ? "Document edits require a fresh review before browser preparation." : "Application pipeline updated by you. No external submission was made.");
    } else if (data.action === "document") {
      if (data.id) {
        const [original] = await db.select().from(documents).where(eq(documents.id, data.id));
        if (original?.context && original.kind !== data.kind) throw new Error("This job-linked document keeps its original type. Create a new document for another purpose.");
        const changed = await db.update(documents).set({ name: data.name, kind: data.kind, content: data.content, demo: false }).where(eq(documents.id, data.id)).returning();
        if (!changed.length) throw new Error("Document not found.");
      } else await db.insert(documents).values({ id: crypto.randomUUID(), name: data.name, kind: data.kind, content: data.content });
    } else if (data.action === "deleteDocument") {
      await db.delete(documents).where(eq(documents.id, data.id));
    } else if (data.action === "clearDemo") {
      await db.transaction(async tx => { await tx.delete(jobs).where(eq(jobs.demo, true)); await tx.delete(activities).where(eq(activities.demo, true)); await tx.delete(documents).where(eq(documents.demo, true)); });
    } else if (data.action === "cancelRun") {
      await db.update(runs).set({ status: "cancelled", summary: "Stopped by you. Completed work has been kept; any in-flight provider request may finish, but its result will not be saved.", updatedAt: new Date() }).where(and(eq(runs.id, data.id), eq(runs.status, "running")));
      await logActivity("orchestrator", "Recruiting run stopped", "No further agent steps will be started.", data.id);
    }
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
