import "dotenv/config";
import { test, expect } from "@playwright/test";
import { db } from "@/db";
import { workspace, jobs, applications, documents, activities, runs } from "@/db/schema";
import { eq, notInArray } from "drizzle-orm";
import type { Workspace } from "@/lib/types";
import { sampleJobs } from "@/lib/sample-data";
import { localApplication } from "@/lib/documents";

test.use({ baseURL: process.env.SCOUT_TEST_URL || "http://localhost:3000", viewport: { width: 1440, height: 1000 }, trace: "retain-on-failure" });
test.setTimeout(180000);
test.beforeAll(async () => {
  // Explicit, guarded recovery for an interrupted test of the untouched demo fixture.
  if (process.env.SCOUT_RESTORE_EXAMPLE_FIXTURE !== "1") return;
  const existingJobs = await db.select().from(jobs);
  const existingRuns = await db.select().from(runs);
  const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
  if (existingJobs.length !== 8 || existingJobs.some(j => !j.demo) || existingRuns.length || config.profile.email) throw new Error("Refusing fixture recovery on a non-example workspace.");
  for (const job of sampleJobs) await db.update(jobs).set({ saved: job.saved, hidden: job.hidden }).where(eq(jobs.id, job.id));
  await db.delete(activities).where(eq(activities.demo, false));
});

test("Scout: navigation, persistence, approvals, live tools, and mobile layout", async ({ page, request }) => {
  page.setDefaultTimeout(15000);
  const baseline = await (await request.get("/api/workspace")).json() as Workspace;
  const beforeIds = { jobs: (await db.select({ id: jobs.id }).from(jobs)).map(r => r.id), documents: (await db.select({ id: documents.id }).from(documents)).map(r => r.id), activities: (await db.select({ id: activities.id }).from(activities)).map(r => r.id), runs: (await db.select({ id: runs.id }).from(runs)).map(r => r.id) };
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  try {
    await page.goto("/"); await expect(page.getByRole("heading", { name: /Good morning/ })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "artifacts/scout-desktop-tested.png", fullPage: true, animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const displayedOverviewApplications = await page.locator(".metric-card").nth(1).locator(".metric-number-line strong").textContent();
    expect(displayedOverviewApplications?.trim()).toBe(String(baseline.applications.length).padStart(2, "0"));
    await page.locator(".nav-item").filter({ hasText: "Applications" }).click();
    await expect(page.locator(".pipeline-toolbar")).toContainText(`${baseline.applications.length} applications`);
    const visibleBoardStatuses = new Set(["draft", "review", "approved", "applied", "interview", "offer"]);
    const visibleBoardCount = baseline.applications.filter(a => visibleBoardStatuses.has(a.status)).length;
    expect(await page.locator(".kanban-column .application-card").count()).toBe(baseline.applications.length);
    expect(visibleBoardCount + baseline.applications.filter(a => a.status === "rejected").length).toBe(baseline.applications.length);
    await page.locator(".nav-item").filter({ hasText: "Overview" }).click();
    await expect(page.locator(".metric-card").nth(1).locator(".metric-number-line strong")).toHaveText(String(baseline.applications.length).padStart(2, "0"));

    await page.locator(".nav-item").filter({ hasText: "Discover jobs" }).click();
    await page.getByRole("textbox", { name: "Search jobs" }).fill("Linear");
    await page.getByRole("combobox", { name: "Job source filter" }).selectOption("demo");
    await page.getByRole("combobox", { name: "Job geography filter" }).selectOption("all");
    await expect(page.locator(".job-card")).toHaveCount(1);
    await page.locator(".job-card-title").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const originallySaved = baseline.jobs.find(j => j.id === "demo-linear")?.saved;
    await page.getByRole("button", { name: originallySaved ? "Unsave opportunity" : "Save opportunity", exact: true }).click();
    await expect.poll(async () => { const d = await (await request.get("/api/workspace")).json() as Workspace; return d.jobs.find(j => j.id === "demo-linear")?.saved; }).toBe(!originallySaved);
    await page.getByRole("button", { name: "Why it fits", exact: true }).click();
    await expect(page.getByText("The thinking behind the fit")).toBeVisible();
    await page.getByRole("button", { name: "Close dialog", exact: true }).click();
    await page.reload(); await page.getByRole("textbox", { name: "Search jobs" }).fill("Linear");
    await page.getByRole("combobox", { name: "Job source filter" }).selectOption("demo");
    await page.getByRole("combobox", { name: "Job geography filter" }).selectOption("all");
    await expect(page.locator(".job-card .icon-btn")).toHaveAttribute("aria-label", originallySaved ? "Save job" : "Unsave job");

    await page.locator(".nav-item").filter({ hasText: "My profile" }).click();
    await page.getByLabel("Professional headline").fill("Product Designer — persistence test");
    await page.getByRole("button", { name: "Save profile", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Your story is saved");
    await page.reload(); await expect(page.getByLabel("Professional headline")).toHaveValue("Product Designer — persistence test");
    await request.patch("/api/workspace", { data: { action: "profile", profile: baseline.profile } });

    await page.locator(".nav-item").filter({ hasText: "Documents" }).click();
    await page.getByRole("button", { name: "New document", exact: true }).click();
    await page.getByLabel("Document name").fill("Scout browser test note");
    await page.getByRole("combobox", { name: "Document type", exact: true }).selectOption("notes");
    await page.getByRole("textbox", { name: "Document content" }).fill("A test document proving that edits persist in PostgreSQL.");
    await page.getByRole("button", { name: "Save document", exact: true }).click();
    await expect(page.getByRole("button", { name: "Scout browser test note", exact: true })).toBeVisible();
    await page.reload(); await expect(page.getByRole("button", { name: "Scout browser test note", exact: true })).toBeVisible();

    const notionJob = baseline.jobs.find(j => j.id === "demo-notion")!;
    const cleanFixture = localApplication(baseline.profile, notionJob);
    await db.update(applications).set({ coverLetter: cleanFixture.coverLetter, tailoredResume: cleanFixture.tailoredResume, tailoring: cleanFixture.report, status: "review", notes: "", followUpDate: "", browserTaskId: null, browserStatus: null, browserTrace: null }).where(eq(applications.id, "demo-app-notion"));
    await page.goto("/?view=applications");
    await page.locator('[data-application-id="demo-app-notion"]').getByRole("button", { name: "Product Designer, Core", exact: true }).click();
    await page.getByRole("textbox", { name: "Your notes", exact: true }).fill("Reviewed in a real browser. This is a test note.");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect.poll(async () => { const d = await (await request.get("/api/workspace")).json() as Workspace; return d.applications.find(a => a.jobId === "demo-notion")?.notes; }, { timeout: 15000, intervals: [500, 1000, 1500] }).toContain("real browser");
    const approve = page.getByRole("button", { name: "Approve draft", exact: true });
    if (await approve.isVisible()) {
      await page.getByRole("button", { name: "Cover letter", exact: true }).click();
      await expect(page.getByLabel("Cover letter")).not.toHaveValue("");
      await approve.click();
    }
    await expect(page.getByRole("button", { name: "Prepare in browser", exact: true })).toBeDisabled();
    const demoBrowser = await request.post("/api/browser", { data: { applicationId: "demo-app-notion", consent: true } });
    expect(demoBrowser.status()).toBe(400); expect((await demoBrowser.json()).error).toContain("Example jobs");
    await page.getByRole("button", { name: "Close dialog", exact: true }).click();

    await page.locator(".nav-item").filter({ hasText: "Agent workspace" }).click();
    const matching = page.getByRole("switch", { name: "Enable Matching Agent" });
    await matching.click(); await expect(matching).toHaveAttribute("aria-checked", "false");
    await page.reload(); await expect(matching).toHaveAttribute("aria-checked", "false");
    await matching.click(); await expect(matching).toHaveAttribute("aria-checked", "true");

    await page.keyboard.press("Control+k");
    await page.getByRole("textbox", { name: "Search your workspace" }).fill("Linear");
    await expect(page.locator(".command-results")).toContainText("Linear");
    await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.goto("/"); await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "artifacts/scout-mobile-tested.png", fullPage: true, animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole("button", { name: "Meet your recruiting team", exact: true })).toBeInViewport();
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.locator(".sidebar.mobile-open")).toBeVisible();
    await page.locator(".nav-item").filter({ hasText: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Make Scout your own." })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: "artifacts/scout-settings-tested.png", fullPage: true, animations: "disabled" });

    const crossOrigin = await request.patch("/api/workspace", { headers: { Origin: "https://untrusted.example" }, data: { action: "job", id: "demo-linear", saved: true } });
    expect(crossOrigin.status()).toBe(400); expect((await crossOrigin.json()).error).toContain("Cross-origin");
    const badUrl = await request.post("/api/jobs/import", { data: { url: "https://127.0.0.1/private" } });
    expect(badUrl.status()).toBe(400); expect((await badUrl.json()).error).toContain("Supported sources");
    const invalidPrefs = await request.patch("/api/workspace", { data: { action: "preferences", preferences: { ...baseline.preferences, boards: [{ provider: "greenhouse", slug: "../invalid" }] } } });
    expect(invalidPrefs.status()).toBe(400);

    if (!baseline.connections.nvidia) {
      await request.patch("/api/workspace", { data: { action: "preferences", preferences: { ...baseline.preferences, boards: [{ provider: "greenhouse", slug: "figma" }], minMatch: 50, enabledAgents: { discovery: true, matching: true, application: true, outreach: true } } } });
      await page.goto("/"); await page.getByRole("button", { name: "Run job search", exact: true }).click();
      const responsePromise = page.waitForResponse(r => r.url().endsWith("/api/agents") && r.request().method() === "POST");
      await page.getByRole("button", { name: "Find my next opportunity", exact: true }).click();
      const runResponse = await responsePromise; expect(runResponse.status()).toBe(202); const { id: runId } = await runResponse.json();
      await expect.poll(async () => { const d = await (await request.get("/api/workspace")).json() as Workspace; return d.runs.find(r => r.id === runId)?.status; }, { timeout: 65000, intervals: [1000, 2000, 3000] }).toBe("completed");
      let current = await (await request.get("/api/workspace")).json() as Workspace;
      const live = current.jobs.find(j => !j.demo); expect(live).toBeTruthy();
      expect(current.activities.some(a => a.runId === runId && a.agent === "discovery" && a.status === "success")).toBe(true);
      const imported = await request.post("/api/jobs/import", { data: { url: live!.url } }); expect(imported.status()).toBe(200);
      expect((await imported.json()).job.demo).toBe(false);
      const draft = await request.post("/api/agents", { data: { kind: "draft", jobId: "demo-notion" } }); expect(draft.status()).toBe(202); const { id: draftId } = await draft.json();
      await expect.poll(async () => { current = await (await request.get("/api/workspace")).json() as Workspace; return current.runs.find(r => r.id === draftId)?.status; }, { timeout: 20000 }).toBe("completed");
      const draftedApp = current.applications.find(a => a.jobId === "demo-notion");
      expect(draftedApp?.coverLetter).toMatch(/Dear Notion/i);
      expect(draftedApp?.coverLetter).not.toMatch(/here is a draft|please review|STARTER TEMPLATE|EXAMPLE DRAFT/i);
      expect(draftedApp?.tailoredResume).toMatch(/Alex Morgan|Product Designer|SKILLS/i);
      expect(draftedApp?.tailoredResume).not.toMatch(/here is a draft|please review|STARTER TEMPLATE/i);
      expect(draftedApp?.coverLetter).toMatch(/Dear Notion/i);
      await page.goto("/?view=applications");
      await page.locator('[data-application-id="demo-app-notion"]').getByRole("button", { name: "Product Designer, Core", exact: true }).click();
      await page.getByRole("button", { name: "Evidence & results", exact: true }).click();
      await expect(page.getByText("What changed for this application")).toBeVisible();
      await page.screenshot({ path: "artifacts/scout-evidence-review.png", fullPage: true, animations: "disabled" });
      await page.getByRole("button", { name: "Tailored resume", exact: true }).click();
      await page.getByRole("button", { name: "Preview layout", exact: true }).click();
      await expect(page.locator(".resume-paper")).toBeVisible();
      const downloadReady = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download PDF", exact: true }).click();
      const downloaded = await downloadReady; expect(downloaded.suggestedFilename()).toMatch(/_Notion_.*_Resume\.pdf/);
      await page.screenshot({ path: "artifacts/scout-resume-preview.png", fullPage: true, animations: "disabled" });
      await page.getByRole("button", { name: "Close dialog", exact: true }).click();
      expect(live?.salary).toBeTruthy();
      expect(live?.salary).not.toBe("Salary not listed");
      const outreach = await request.post("/api/agents", { data: { kind: "outreach", jobId: "demo-notion" } }); expect(outreach.status()).toBe(202); const { id: outreachId } = await outreach.json();
      await expect.poll(async () => { current = await (await request.get("/api/workspace")).json() as Workspace; return current.runs.find(r => r.id === outreachId)?.status; }, { timeout: 20000 }).toBe("completed");
      expect(current.documents.some(d => d.kind === "outreach" && d.content.includes("not been sent"))).toBe(true);
      const interviewJobId = `test-interview-${crypto.randomUUID()}`;
      const interviewJob = { ...notionJob, id: interviewJobId, title: "Product Designer, Accessibility", company: "Scout Interview Test", description: "Responsibilities\nDesign accessible components for a shared design system.\nConduct usability research to validate product interactions.\nDevelop interactive Figma prototypes and test keyboard navigation.\nCollaborate with engineers and product managers on implementation.\nRequirements\nExperience with Figma libraries and accessibility standards.", demo: true, saved: false, hidden: false, createdAt: new Date() };
      await db.insert(jobs).values(interviewJob);
      await page.goto("/?view=jobs");
      await page.getByRole("combobox", { name: "Job geography filter" }).selectOption("all");
      await page.getByRole("textbox", { name: "Search jobs" }).fill("Scout Interview Test");
      await expect(page.locator(".job-card")).toHaveCount(1);
      await page.locator(".job-card-title").click();
      await page.getByRole("button", { name: "Interview prep", exact: true }).click();
      await expect(page.getByText("Practice for the role, not just the interview.")).toBeVisible();
      const prepResponsePromise = page.waitForResponse(response => response.url().endsWith("/api/agents") && response.request().method() === "POST");
      await page.getByRole("button", { name: "Create job-specific interview prep", exact: true }).click();
      const prepResponse = await prepResponsePromise; expect(prepResponse.status()).toBe(202); const { id: prepId } = await prepResponse.json();
      await expect.poll(async () => { current = await (await request.get("/api/workspace")).json() as Workspace; return current.runs.find(r => r.id === prepId)?.status; }, { timeout: 20000 }).toBe("completed");
      const prep = current.documents.find(d => d.jobId === interviewJobId && d.kind === "interview");
      expect(prep?.context?.jobBrief.title).toBe(interviewJob.title);
      expect(prep?.context?.interview?.questions).toHaveLength(8);
      expect(prep?.content).toContain("From the posting: Design accessible components");
      expect(prep?.content).not.toContain("1. Walk me through a project relevant to this role.");
      await expect(page.locator(".interview-question-card")).toHaveCount(8, { timeout: 12000 });
      await expect(page.locator(".interview-question-card").first()).toContainText("accessible components");
      await page.screenshot({ path: "artifacts/scout-job-specific-interview.png", fullPage: true, animations: "disabled" });
      const prepDownloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download PDF", exact: true }).click();
      const prepDownload = await prepDownloadPromise;
      expect(prepDownload.suggestedFilename()).toMatch(/_Scout_Interview_Test_Product_Designer_Accessibility_Interview_Prep\.pdf$/);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator(".interview-workspace-heading").scrollIntoViewIfNeeded();
      await page.screenshot({ path: "artifacts/scout-job-specific-interview-mobile.png", fullPage: true, animations: "disabled" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByRole("button", { name: "Close dialog", exact: true }).click();
      await page.setViewportSize({ width: 1440, height: 1000 });

    }
    expect(errors).toEqual([]);
  } finally {
    // Restore only this isolated sandbox's initial fixture state after the test.
    const currentRuns = await db.select().from(runs);
    for (const run of currentRuns.filter(r => r.status === "running" && !baseline.runs.some(b => b.id === r.id))) await db.update(runs).set({ status: "cancelled", summary: "Cancelled by test cleanup", updatedAt: new Date() }).where(eq(runs.id, run.id));
    await db.update(workspace).set({ profile: baseline.profile, preferences: baseline.preferences }).where(eq(workspace.id, 1));
    for (const job of baseline.jobs) await db.update(jobs).set({ saved: job.saved, hidden: job.hidden, score: job.score, reason: job.reason }).where(eq(jobs.id, job.id));
    for (const app of baseline.applications) await db.update(applications).set({ status: app.status, coverLetter: app.coverLetter, tailoredResume: app.tailoredResume, tailoring: app.tailoring, notes: app.notes, followUpDate: app.followUpDate, browserTaskId: app.browserTaskId, browserStatus: app.browserStatus, browserSessionId: app.browserSessionId, browserLiveUrl: app.browserLiveUrl, browserSubmit: app.browserSubmit, browserTrace: app.browserTrace, updatedAt: new Date(app.updatedAt) }).where(eq(applications.id, app.id));
    if (baseline.jobs.length) await db.delete(jobs).where(notInArray(jobs.id, beforeIds.jobs));
    if (beforeIds.documents.length) await db.delete(documents).where(notInArray(documents.id, beforeIds.documents)); else await db.delete(documents);
    if (beforeIds.activities.length) await db.delete(activities).where(notInArray(activities.id, beforeIds.activities)); else await db.delete(activities);
    if (beforeIds.runs.length) await db.delete(runs).where(notInArray(runs.id, beforeIds.runs)); else await db.delete(runs);
  }
});
