import "dotenv/config";
import { test, expect } from "@playwright/test";
import { documentSourceWarning, documentIssues, hasPlaceholderContent, isExampleResume, isUsableResume } from "@/lib/documents";
import { tailorWithNemotron, tailorApplicationWithFallback } from "@/lib/resume-agent";
import { buildJobBrief } from "@/lib/job-brief";
import { POST as browserPrepare } from "@/app/api/browser/route";
import { db, pool } from "@/db";
import { applications, jobs, workspace } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { Job, Profile } from "@/lib/types";
test.use({ baseURL: "http://localhost:3000" });

const baseProfile: Profile = {
  name: "Jordan Lee", email: "jordan.lee@gmail.com", phone: "", linkedin: "", location: "Toronto, ON, Canada", headline: "Product Specialist", experience: "5 years", targetRoles: "Forward Deployed Engineer",
  skills: "Python, SQL, Customer success, Figma, Design systems",
  resume: `Jordan Lee
Toronto, ON, Canada | jordan.lee@gmail.com

PROFESSIONAL SUMMARY
Product specialist with five years of experience.

SKILLS
Python, SQL, Customer success, Figma, Design systems

WORK EXPERIENCE
Product Designer | Northstar Systems | 2020-Present
- Designed end-to-end product experiences and facilitated user research with customers.
- Reduced onboarding time from 10 to 7 days by coordinating customer handoffs.

EDUCATION
Bachelor of Commerce | York University | 2019`,
  portfolio: "", salaryMin: 120000, salaryMax: 180000, workStyle: "Remote or hybrid",
};
const job: Job = {
  id: "source-guard-job", title: "Forward Deployed Engineer", company: "Guard Test Co", location: "Toronto, Canada", workplace: "Hybrid", employment: "Full-time", salary: "Not disclosed", tags: [], score: 80, reason: "", source: "Test",
  url: "https://job-boards.greenhouse.io/guardtest/jobs/12345", description: "Deploy product integrations for customers. Write Python and SQL to configure customer environments. Partner with product and engineering teams on implementation.",
  demo: false, saved: false, hidden: false, createdAt: new Date().toISOString(),
};

test("example resume content is detected even when the header was deleted", () => {
  const edited = `Jordan Lee\nToronto, ON | example@gmail.com | https://www.example.com\n\nPROFESSIONAL SUMMARY\nProduct designer with five years of experience.\n\nWORK EXPERIENCE\nProduct Designer · Example Studio · 2021–present\n- Designed end-to-end web experiences.`;
  expect(isExampleResume(edited)).toBe(true);
  expect(documentSourceWarning(edited)).toContain("Example Studio");
  expect(isUsableResume(edited)).toBe(false);
  expect(isUsableResume(baseProfile.resume)).toBe(true);
});

test("placeholder contact details are detected without flagging real addresses", () => {
  expect(hasPlaceholderContent("example@gmail.com")).toBe(true);
  expect(hasPlaceholderContent("https://www.example.com")).toBe(true);
  expect(hasPlaceholderContent("jordan@example.test")).toBe(true);
  expect(hasPlaceholderContent("jordan@example.com")).toBe(true);
  expect(hasPlaceholderContent("jordan.lee@northstar.ca")).toBe(false);
  expect(hasPlaceholderContent("jordan.lee@gmail.com")).toBe(false);
  expect(hasPlaceholderContent("https://jordanlee.design")).toBe(false);
  expect(documentIssues("Jordan Lee\ncontact: example@gmail.com")).toContain("Replace placeholder contact details (such as an example.com address) before submitting.");
});

test("draft generation refuses to build applications from example source material", async () => {
  const profile = { ...baseProfile, resume: "Jordan Lee\n\nWORK EXPERIENCE\nProduct Designer · Example Studio · 2021-present\n- Designed products." };
  const brief = buildJobBrief(job);
  await expect(tailorWithNemotron(profile, job, async () => {}, brief)).rejects.toThrow(/Example Studio/);
  await expect(tailorApplicationWithFallback(profile, job, brief, async () => {})).rejects.toThrow(/Example Studio/);
});

test("browser preparation is blocked when the master resume or prepared documents still contain example content", async ({ request }) => {
  const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
  const originalProfile = config.profile;
  const id = `source-guard-${crypto.randomUUID()}`;
  await db.insert(jobs).values({ ...job, id, createdAt: new Date(job.createdAt) });
  const appId = `source-guard-app-${crypto.randomUUID()}`;
  await db.insert(applications).values({
    id: appId, jobId: id, status: "approved",
    tailoredResume: "Jordan Lee\nToronto, ON | example@gmail.com | https://www.example.com\n\nPROFESSIONAL SUMMARY\nProduct designer with five years of experience.\n\nWORK EXPERIENCE\nProduct Designer · Example Studio · 2021–present\n- Designed end-to-end web experiences.",
    coverLetter: "Dear Guard Test Co team, I am applying for the Forward Deployed Engineer role and have designed end-to-end web experiences. I look forward to a conversation. Jordan Lee",
  });
  try {
    // Case 1: master resume still holds sample experience.
    await db.update(workspace).set({ profile: { ...originalProfile, email: "real.person@gmail.com", phone: "", linkedin: "", resume: "Real Person\n\nWORK EXPERIENCE\nDesigner · Example Studio · 2020-Present\n- Designed products." } }).where(eq(workspace.id, 1));
    const first = await request.post("/api/browser", { data: { applicationId: appId, consent: true } });
    expect(first.status()).toBe(400);
    expect((await first.json()).error).toContain("Example Studio");

    // Case 2: master resume is real, but the prepared documents still contain placeholders.
    await db.update(workspace).set({ profile: { ...originalProfile, email: "real.person@gmail.com", phone: "", linkedin: "", resume: baseProfile.resume } }).where(eq(workspace.id, 1));
    const second = await request.post("/api/browser", { data: { applicationId: appId, consent: true } });
    expect(second.status()).toBe(400);
    const message = (await second.json()).error;
    expect(message).toContain("example or placeholder content");

    // Case 3: placeholder profile email is rejected on its own.
    await db.update(workspace).set({ profile: { ...originalProfile, email: "example@gmail.com", phone: "", linkedin: "", resume: baseProfile.resume } }).where(eq(workspace.id, 1));
    const third = await request.post("/api/browser", { data: { applicationId: appId, consent: true } });
    expect(third.status()).toBe(400);
    expect((await third.json()).error).toContain("placeholder");
  } finally {
    await db.delete(applications).where(eq(applications.id, appId));
    await db.delete(jobs).where(eq(jobs.id, id));
    await db.update(workspace).set({ profile: originalProfile }).where(eq(workspace.id, 1));
  }
});

test("application approval is blocked while prepared documents still contain example content", async ({ request }) => {
  const id = `approval-guard-${crypto.randomUUID()}`;
  await db.insert(jobs).values({ ...job, id, createdAt: new Date(job.createdAt) });
  const appId = `approval-guard-app-${crypto.randomUUID()}`;
  await db.insert(applications).values({
    id: appId, jobId: id, status: "draft",
    tailoredResume: "Jordan Lee\n\nWORK EXPERIENCE\nDesigner · Example Studio · 2020-Present\n- Designed products.",
    coverLetter: "Dear Guard Test Co team, I am applying and have designed products. Jordan Lee",
  });
  try {
    const response = await request.patch("/api/workspace", { data: { action: "application", id: appId, status: "approved" } });
    expect(response.status()).toBe(400);
    expect((await response.json()).error).toContain("example content");
  } finally {
    await db.delete(applications).where(eq(applications.id, appId));
    await db.delete(jobs).where(eq(jobs.id, id));
  }
});
