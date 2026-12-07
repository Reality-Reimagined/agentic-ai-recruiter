import "dotenv/config";
import { test, expect } from "@playwright/test";
import { db } from "@/db";
import { jobs, documents } from "@/db/schema";
import { eq } from "drizzle-orm";
import { localInterviewGuide } from "@/lib/interview-prep";
import type { Job, Workspace } from "@/lib/types";
test.use({ baseURL: process.env.SCOUT_TEST_URL || "http://localhost:3000", acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
test.setTimeout(60000);

test("native form export downloads edited resumes and job-linked interview prep", async ({ page, request }) => {
  page.setDefaultTimeout(15000); const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  const data = await (await request.get("/api/workspace")).json() as Workspace;
  const app = data.applications.find(item => item.tailoredResume && item.coverLetter); expect(app).toBeTruthy();
  const appJob = data.jobs.find(item => item.id === app!.jobId)!;
  const testJobId = `download-guide-${crypto.randomUUID()}`; const testDocumentId = `download-interview-${crypto.randomUUID()}`;
  const guideJob: Job = { ...appJob, id: testJobId, title: "Senior Product Designer · Interview export", company: "Scout PDF Test", description: "Responsibilities\nDesign accessible components for a shared product design system.\nConduct usability research and test interactive prototypes in Figma.\nCollaborate with product managers and engineers to improve customer workflows.\nRequirements\nExperience maintaining reusable Figma libraries and accessible design patterns.", url: "https://example.test/jobs/interview-export", demo: false, saved: false, hidden: false, createdAt: new Date().toISOString() };
  try {
    await db.insert(jobs).values({ ...guideJob, createdAt: new Date(guideJob.createdAt) });
    const generated = localInterviewGuide(data.profile, guideJob);
    await db.insert(documents).values({ id: testDocumentId, jobId: testJobId, context: generated.context, name: "Scout PDF Test · Senior Product Designer · Interview prep", kind: "interview", content: generated.content, demo: false });

    await page.goto("/?view=applications");
    await page.locator(`[data-application-id="${app!.id}"]`).getByRole("button", { name: appJob.title, exact: true }).click();
    await page.getByRole("button", { name: "Tailored resume", exact: true }).click();
    const textarea = page.getByRole("textbox", { name: "Resume for this role", exact: true });
    const marker = "Application export click preserves current edits.";
    await textarea.fill(`${app!.tailoredResume}\n\n${marker}`);
    const resumeDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PDF", exact: true }).click();
    const resumeDownload = await resumeDownloadPromise;
    expect(resumeDownload.suggestedFilename()).toMatch(/_Resume\.pdf$/);
    const formResponse = await request.post("/api/documents/export", { form: { payload: JSON.stringify({ applicationId: app!.id, kind: "resume", format: "pdf", content: `${app!.tailoredResume}\n\n${marker}` }) } });
    expect(formResponse.status()).toBe(200); expect((await formResponse.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await resumeDownload.saveAs("test-results/native-edited-resume.pdf");
    await page.getByRole("button", { name: "Close dialog", exact: true }).click();

    await page.goto("/?view=documents");
    const guideButton = page.locator(".document-card").filter({ hasText: "Scout PDF Test" }).locator(".document-name");
    await expect(guideButton).toContainText("Interview prep"); await guideButton.click();
    await expect(page.getByText("Document created from an earlier posting.")).toHaveCount(0);
    const guideDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PDF", exact: true }).click();
    const guideDownload = await guideDownloadPromise;
    expect(guideDownload.suggestedFilename()).toBe("Alex_Morgan_Scout_PDF_Test_Senior_Product_Designer_Interview_export_Interview_Prep.pdf");
    expect(errors).toEqual([]);
  } finally {
    await db.delete(documents).where(eq(documents.id, testDocumentId));
    await db.delete(jobs).where(eq(jobs.id, testJobId));
  }
});
