import "dotenv/config";
import { test, expect } from "@playwright/test";
import { browserAccount, browserRequest, connectProvider, disconnectProvider, getConnections, getKey } from "@/lib/integrations";
import { GET as connectionsGet } from "@/app/api/connections/route";
import { POST as browserPost, GET as browserGet } from "@/app/api/browser/route";
import { db } from "@/db";
import { applications, activities, jobs, workspace } from "@/db/schema";
import { eq, isNull } from "drizzle-orm";
import { isExampleResume } from "@/lib/documents";

test.use({ baseURL: "http://localhost:3000" });
const KEY = "bu_TEST_SECRET_CLOUD_KEY_937451";
const account = { totalCreditsBalanceUsd: 12.75, monthlyCreditsBalanceUsd: 10.25, additionalCreditsBalanceUsd: 2.5, concurrentSessionLimit: 4, activeSessionCount: 1, planInfo: { planName: "Test Cloud" } };

test("Browser Use connection verifies the documented billing/account route and reports safe credit metadata", async () => {
  const original = global.fetch; const before = getConnections(); const previous = getKey("browser"); let calls: string[] = [];
  global.fetch = async (input, init) => {
    const url = String(input); calls.push(url);
    expect((init?.headers as Record<string, string>)["X-Browser-Use-API-Key"]).toBe(KEY);
    return new Response(JSON.stringify(account), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    await connectProvider("browser", KEY);
    const billing = await browserAccount();
    expect(calls).toEqual(["https://api.browser-use.com/api/v2/billing/account", "https://api.browser-use.com/api/v2/billing/account"]);
    expect(billing.totalCreditsBalanceUsd).toBe(12.75);
    expect(billing.activeSessionCount).toBe(1); expect(getConnections().browserCreditsUsd).toBe(12.75);
    const request = new Request("http://localhost:3000/api/connections?provider=browser", { headers: { Origin: "http://localhost:3000" } });
    const status = await connectionsGet(request); expect(status.status).toBe(200);
    const safeStatus = await status.json(); expect(safeStatus.account.totalCreditsBalanceUsd).toBe(12.75); expect(JSON.stringify(safeStatus)).not.toContain(KEY);
  } finally {
    global.fetch = original;
    if (!previous && !process.env.BROWSER_USE_API_KEY) disconnectProvider("browser");
    else if (before.browser && !process.env.BROWSER_USE_API_KEY) {
      // Restore the validated mock key only within this disposable test worker.
      await connectProvider("browser", KEY);
    }
  }
});

test("Browser Use creation details are useful, bounded, and never echo an API token", async () => {
  const original = global.fetch; const previous = getKey("browser");
  global.fetch = async (input, init) => {
    const url = String(input);
    expect((init?.headers as Record<string, string>)["X-Browser-Use-API-Key"]).toBe(KEY);
    if (url.endsWith("/billing/account")) return new Response(JSON.stringify(account), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ detail: [
      { loc: ["body", "sessionSettings"], msg: "session settings are not available" },
      { loc: ["body", "api_key"], msg: `rejected ${KEY}` },
    ] }), { status: 400, headers: { "Content-Type": "application/json" } });
  };
  try {
    if (previous !== KEY) await connectProvider("browser", KEY);
    let failure: unknown;
    try { await browserRequest("tasks", { body: { task: "Inspect a test posting and stop before submission." } }); } catch (error) { failure = error; }
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain("body.sessionSettings");
    expect((failure as Error).message).not.toContain(KEY);
    expect((failure as Error).message.length).toBeLessThan(1100);
  } finally { global.fetch = original; if (!previous && !process.env.BROWSER_USE_API_KEY) disconnectProvider("browser"); }
});

test("overview and application board share exactly the same saved applications and statuses", async ({ request }) => {
  const response = await request.get("/api/workspace"); expect(response.status()).toBe(200);
  const data = await response.json(); const stored = await db.select().from(applications);
  expect(data.applications).toHaveLength(stored.length);
  expect(data.applications.length).toBe(stored.length);
  const counts = new Map<string, number>();
  for (const app of data.applications) counts.set(app.status, (counts.get(app.status) || 0) + 1);
  const open = ["draft", "review", "approved", "applied", "interview", "offer"].reduce((sum, status) => sum + (counts.get(status) || 0), 0);
  expect(open + (counts.get("rejected") || 0)).toBe(data.applications.length);
  expect(data.applications.filter((app: { status: string }) => app.status === "approved").length).toBe(counts.get("approved"));
  expect(data.applications.every((app: { id: string }) => stored.some(row => row.id === app.id))).toBe(true);
});



test("browser readiness precisely distinguishes a saved email from the example master resume", async ({ request }) => {
  const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
  const originalProfile = config.profile;
  const id = `browser-readiness-${crypto.randomUUID()}`;
  const job = { id, title: "Product Designer", company: "Readiness Test", location: "Toronto, Canada", workplace: "Hybrid", employment: "Full-time", salary: "Not disclosed", tags: [], score: 80, reason: "", source: "Test", url: "https://job-boards.greenhouse.io/readiness/jobs/12345", description: "Design a thoughtful product experience for customers and partner with engineering to validate interactions.", saved: false, hidden: false, demo: false, createdAt: new Date() };
  await db.insert(jobs).values(job);
  const appId = `browser-readiness-app-${crypto.randomUUID()}`;
  await db.insert(applications).values({ id: appId, jobId: id, status: "approved", tailoredResume: "Jordan Lee\nSenior Designer\nWORK EXPERIENCE\nProduct Designer | Northstar | 2020–Present\n- Designed product experiences.", coverLetter: "Dear Readiness Test team, I am applying for the Product Designer role and have designed product experiences. I look forward to a conversation. Jordan Lee" });
  try {
    await db.update(workspace).set({ profile: { ...originalProfile, email: "candidate.real@gmail.com", resume: "Jordan Lee\nEXAMPLE RESUME — replace with your own experience before using agents." } }).where(eq(workspace.id, 1));
    const response = await request.post("/api/browser", { data: { applicationId: appId, consent: true } });
    expect(response.status()).toBe(400); const message = (await response.json()).error;
    expect(message).toContain("master resume is not ready"); expect(message).toContain("example content");
    expect(message).not.toContain("placeholder"); expect(message).not.toContain("email is missing");
  } finally {
    await db.delete(applications).where(eq(applications.id, appId)); await db.delete(jobs).where(eq(jobs.id, id));
    await db.update(workspace).set({ profile: originalProfile }).where(eq(workspace.id, 1));
  }
});


test("changing one application stage refreshes the Overview summary and Applications board from the same row", async ({ page, request }) => {
  page.setDefaultTimeout(12000);
  const before = await (await request.get("/api/workspace")).json();
  const target = before.applications.find((app: { status: string }) => app.status !== "rejected"); expect(target).toBeTruthy();
  const priorStatus = target.status;
  const move = await request.patch("/api/workspace", { data: { action: "application", id: target.id, status: "interview" } }); expect(move.status()).toBe(200);
  const current = await (await request.get("/api/workspace")).json();
  const interviewCount = current.applications.filter((app: { status: string }) => app.status === "interview").length;
  try {
    await page.goto("/");
    const strip = page.locator(".dashboard-pipeline-strip");
    await expect(strip.locator("> div").first().locator("span")).toHaveText(String(current.applications.length));
    await expect(strip.locator("> div").filter({ hasText: "to review" }).locator("span")).toHaveText(String(current.applications.filter((a: { status: string }) => ["draft", "review"].includes(a.status)).length));
    await expect(page.locator(".metric-card").nth(1).locator(".metric-number-line strong")).toHaveText(String(current.applications.length).padStart(2, "0"));
    await page.locator(".nav-item").filter({ hasText: "Applications" }).click();
    await expect(page.locator(".pipeline-toolbar")).toContainText(`${current.applications.length} applications`);
    await expect(page.locator(".kanban-column").filter({ hasText: "In conversation" })).toContainText(String(current.applications.filter((app: { status: string }) => ["interview", "offer"].includes(app.status)).length));
    expect(await page.locator(".kanban-column .application-card").count()).toBe(current.applications.length);
  } finally { await request.patch("/api/workspace", { data: { action: "application", id: target.id, status: priorStatus } }); }
});


test("browser trace captures steps, screenshots, cost and output for the CRM", async () => {
  const originalFetch = global.fetch; const previousKey = getKey("browser");
  const task = {
    id: "trace-task-1", sessionId: "trace-session-1", status: "finished", isSuccess: true, cost: "0.024",
    startedAt: "2026-10-16T10:00:00Z", finishedAt: "2026-10-16T10:01:00Z",
    output: "Prepared fields: Legal Name, Email, Website. Missing: Phone, LinkedIn. Current URL: https://jobs.ashbyhq.com/ramp/x/application",
    steps: [
      { number: 1, url: "https://jobs.ashbyhq.com/ramp/x", actions: ['{"action":"click"}'], nextGoal: "Open the application form", evaluationPreviousGoal: "", memory: "On the job page", screenshotUrl: "https://cdn.example.test/step1.png", duration: 6 },
      { number: 2, url: "https://jobs.ashbyhq.com/ramp/x/application", actions: ['{"action":"input_text"}'], nextGoal: "Fill name and email", evaluationPreviousGoal: "Opened the form", memory: "Filled three fields", screenshotUrl: "https://cdn.example.test/step2.png", duration: 4 },
    ],
  };
  let createBody: Record<string, unknown> = {};
  global.fetch = async (input, init) => {
    const url = String(input); const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.endsWith("/billing/account")) return new Response(JSON.stringify(account), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url.endsWith("/sessions") && init?.method === "POST") return new Response(JSON.stringify({ id: "trace-session-1", liveUrl: "https://live.browser-use.com/trace" }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url.endsWith("/tasks") && init?.method === "POST") { createBody = body; return new Response(JSON.stringify({ id: "trace-task-1", sessionId: "trace-session-1", status: "created" }), { status: 200, headers: { "Content-Type": "application/json" } }); }
    if (url.includes("/tasks/trace-task-1")) return new Response(JSON.stringify(task), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
  const originalProfile = config.profile; const originalPrefs = config.preferences;
  const id = `trace-app-${crypto.randomUUID()}`;
  await db.insert(jobs).values({ id, title: "Forward Deployed Engineer", company: "Trace Co", location: "Toronto, Canada", workplace: "Remote", employment: "Full-time", salary: "Not disclosed", tags: [], score: 80, reason: "", source: "Test", url: "https://jobs.ashbyhq.com/traceco/jobs/abc", description: "Deploy integrations for customers and produce technical documentation.", demo: false, saved: false, hidden: false, createdAt: new Date() });
  const appId = `trace-app-row-${crypto.randomUUID()}`;
  await db.insert(applications).values({ id: appId, jobId: id, status: "approved", tailoredResume: "Jordan Lee\nToronto | jordan.lee@gmail.com\n\nWORK EXPERIENCE\nDesigner | Northstar | 2020-Present\n- Designed products.", coverLetter: "Dear Trace Co team, I am applying and have designed products. Jordan Lee" });
  try {
    await connectProvider("browser", KEY);
    await db.update(workspace).set({ profile: { ...originalProfile, email: "real.person@gmail.com", phone: "+1 555 555 1234", linkedin: "", resume: originalProfile.resume } }).where(eq(workspace.id, 1));
    await db.update(workspace).set({ preferences: { ...originalPrefs, autoMarkApplied: true } }).where(eq(workspace.id, 1));
    const prepare = await browserPost(new Request("http://localhost:3000/api/browser", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" }, body: JSON.stringify({ applicationId: appId, consent: true }) }));
    expect(prepare.status).toBe(200);
    const prepared = await prepare.json();
    expect(prepared.sessionId).toBe("trace-session-1");
    expect(prepared.liveUrl).toBe("https://live.browser-use.com/trace");
    expect(prepared.submitMode).toBe(false);
    expect(createBody.sessionId).toBe("trace-session-1");
    expect(String(createBody.task)).toContain("DO NOT SUBMIT");
    // Fetch the trace and confirm it lands in the CRM.
    const traceResponse = await browserGet(new Request(`http://localhost:3000/api/browser?applicationId=${appId}`, { headers: { Origin: "http://localhost:3000" } }));
    expect(traceResponse.status).toBe(200);
    const body = await traceResponse.json();
    expect(body.steps).toHaveLength(2);
    expect(body.steps[0].screenshotUrl).toBe("https://cdn.example.test/step1.png");
    expect(body.steps[1].nextGoal).toBe("Fill name and email");
    expect(body.cost).toBe("0.024");
    expect(body.output).toContain("Current URL");
    expect(body.liveUrl).toBe("https://live.browser-use.com/trace");
    const [stored] = await db.select().from(applications).where(eq(applications.id, appId));
    expect(stored.browserTrace?.steps).toHaveLength(2);
    expect(stored.browserTrace?.cost).toBe("0.024");
    expect(stored.browserSubmit).toBe(false);
    expect(stored.browserLiveUrl).toBe("https://live.browser-use.com/trace");
  } finally {
    global.fetch = originalFetch;
    if (!previousKey && !process.env.BROWSER_USE_API_KEY) disconnectProvider("browser");
    await db.delete(applications).where(eq(applications.id, appId));
    await db.delete(jobs).where(eq(jobs.id, id));
    await db.update(workspace).set({ profile: originalProfile, preferences: originalPrefs }).where(eq(workspace.id, 1));
  }
});

test("a reported browser submission advances the application to Applied only when opted in", async () => {
  const originalFetch = global.fetch; const previousKey = getKey("browser");
  const task = { id: "submit-task-1", sessionId: "submit-session-1", status: "finished", isSuccess: true, cost: "0.03", output: "Application submitted. Confirmation text shown.", steps: [{ number: 1, url: "https://jobs.ashbyhq.com/submitco/x/application", actions: ['{"action":"click"}'], nextGoal: "Submit", memory: "", evaluationPreviousGoal: "", screenshotUrl: "", duration: 3 }] };
  let submitBody: Record<string, unknown> = {};
  global.fetch = async (input, init) => {
    const url = String(input); const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.endsWith("/billing/account")) return new Response(JSON.stringify(account), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url.endsWith("/sessions") && init?.method === "POST") return new Response(JSON.stringify({ id: "submit-session-1", liveUrl: null }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url.endsWith("/tasks") && init?.method === "POST") { submitBody = body; return new Response(JSON.stringify({ id: "submit-task-1", sessionId: "submit-session-1", status: "created" }), { status: 200, headers: { "Content-Type": "application/json" } }); }
    if (url.includes("/tasks/submit-task-1")) return new Response(JSON.stringify(task), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
  const originalProfile = config.profile; const originalPrefs = config.preferences;
  const id = `submit-app-${crypto.randomUUID()}`;
  await db.insert(jobs).values({ id, title: "Forward Deployed Engineer", company: "Submit Co", location: "Toronto, Canada", workplace: "Remote", employment: "Full-time", salary: "Not disclosed", tags: [], score: 80, reason: "", source: "Test", url: "https://jobs.ashbyhq.com/submitco/jobs/abc", description: "Deploy integrations for customers and produce technical documentation.", demo: false, saved: false, hidden: false, createdAt: new Date() });
  const appId = `submit-row-${crypto.randomUUID()}`;
  await db.insert(applications).values({ id: appId, jobId: id, status: "approved", tailoredResume: "Jordan Lee\nToronto | jordan.lee@gmail.com\n\nWORK EXPERIENCE\nDesigner | Northstar | 2020-Present\n- Designed products.", coverLetter: "Dear Submit Co team, I am applying and have designed products. Jordan Lee" });
  try {
    await connectProvider("browser", KEY);
    await db.update(workspace).set({ profile: { ...originalProfile, email: "real.person@gmail.com", phone: "+1 555 555 1234", resume: originalProfile.resume } }).where(eq(workspace.id, 1));
    // Auto-advance ON.
    await db.update(workspace).set({ preferences: { ...originalPrefs, autoMarkApplied: true } }).where(eq(workspace.id, 1));
    const submitted = await browserPost(new Request("http://localhost:3000/api/browser", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" }, body: JSON.stringify({ applicationId: appId, consent: true, submit: true }) }));
    expect(submitted.status).toBe(200);
    expect(String(submitBody.task)).not.toContain("DO NOT SUBMIT");
    expect(String(submitBody.task)).toContain("Complete and SUBMIT");
    expect(String(submitBody.systemPromptExtension)).toContain("authorized to submit");
    await browserGet(new Request(`http://localhost:3000/api/browser?applicationId=${appId}`, { headers: { Origin: "http://localhost:3000" } }));
    let [row] = await db.select().from(applications).where(eq(applications.id, appId));
    expect(row.status).toBe("applied");
    expect(row.browserSubmit).toBe(true);
    // Auto-advance OFF: submission is reported but the stage is left to the user.
    await db.update(workspace).set({ preferences: { ...originalPrefs, autoMarkApplied: false } }).where(eq(workspace.id, 1));
    await db.update(applications).set({ status: "approved", browserTaskId: null, browserStatus: null }).where(eq(applications.id, appId));
    await browserPost(new Request("http://localhost:3000/api/browser", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" }, body: JSON.stringify({ applicationId: appId, consent: true, submit: true }) }));
    await browserGet(new Request(`http://localhost:3000/api/browser?applicationId=${appId}`, { headers: { Origin: "http://localhost:3000" } }));
    [row] = await db.select().from(applications).where(eq(applications.id, appId));
    expect(row.status).toBe("approved");
    const logged = await db.select().from(activities).where(isNull(activities.runId));
    expect(logged.some(a => a.title.includes("please confirm"))).toBe(true);

  } finally {
    global.fetch = originalFetch;
    if (!previousKey && !process.env.BROWSER_USE_API_KEY) disconnectProvider("browser");
    await db.delete(applications).where(eq(applications.id, appId));
    await db.delete(jobs).where(eq(jobs.id, id));
    await db.update(workspace).set({ profile: originalProfile, preferences: originalPrefs }).where(eq(workspace.id, 1));
  }
});
