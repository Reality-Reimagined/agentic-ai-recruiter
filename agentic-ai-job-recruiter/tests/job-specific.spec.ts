import { test, expect } from "@playwright/test";
import { z } from "zod";
import { buildJobBrief, groundedInRequirement, jobFingerprint, requireJobBrief } from "@/lib/job-brief";
import { localApplication } from "@/lib/documents";
import { interviewWithNemotron, localInterviewGuide } from "@/lib/interview-prep";
import { tailorApplicationWithFallback } from "@/lib/resume-agent";
import { parseModelJson } from "@/lib/model-json";
import type { Job, Profile } from "@/lib/types";

const profile: Profile = {
  name: "Alex Rivera", email: "alex@example.test", phone: "", linkedin: "", location: "Toronto, Canada", headline: "Product Specialist", experience: "7 years", salaryMin: 100000, salaryMax: 150000, workStyle: "Remote or hybrid", portfolio: "", targetRoles: "Product Specialist",
  skills: "Salesforce, CRM, Account planning, Revenue forecasting, Figma, Accessibility, User research, Design systems",
  resume: `Alex Rivera
Toronto, Canada

PROFESSIONAL SUMMARY
Product specialist with experience in design and account management.

SKILLS
Salesforce, CRM, Account planning, Revenue forecasting, Figma, Accessibility, User research, Design systems

WORK EXPERIENCE
Product Designer | Studio North | 2022–Present
- Designed accessible components and maintained Figma design system libraries.
- Conducted user research and usability testing with product and engineering partners.
- Developed interactive prototypes for customer account workflows.

Account Manager | Market Lane | 2018–2022
- Managed enterprise account renewals using Salesforce CRM.
- Increased recurring revenue by 20% in 2021 through quarterly customer reviews.
- Maintained pipeline forecasts and tracked renewal risks for account planning.

EDUCATION
Bachelor of Commerce | Example University | 2018`,
  achievements: "",
};
const base: Job = { id: "design-role", title: "Product Specialist", company: "Test Employer", description: "", location: "Toronto, Canada", workplace: "Hybrid", employment: "Full-time", salary: "Not disclosed", tags: [], source: "Fixture", url: "https://example.com/design-role", demo: true, saved: false, hidden: false, score: 80, reason: "", createdAt: new Date().toISOString() };
const design: Job = { ...base, description: `About us
We are a thoughtful software company.
What you'll do
- Design accessible component patterns for a shared design system.
- Conduct user research and usability testing for complex workflows.
- Create interactive prototypes in Figma and validate designs with users.
- Partner with product managers and engineers during implementation.
Requirements
- Experience maintaining Figma libraries and accessibility standards.
Benefits
- Paid time off and dental insurance.
- Annual base salary USD 100,000 to 150,000.
How to apply
Submit your resume through the company careers page.` };
const sales: Job = { ...base, id: "commercial-role", url: "https://example.com/commercial-role", description: `Responsibilities
- Manage enterprise customer renewals and reduce account churn.
- Build account plans and track renewal risk in Salesforce CRM.
- Forecast recurring revenue and report pipeline quality to commercial leaders.
- Conduct quarterly business reviews with enterprise customers.
Requirements
- Experience with Salesforce and complex account negotiations.
Benefits
- Health insurance and paid vacation.` };

test("shared brief selects actual duties and qualifications, not benefits or company boilerplate", () => {
  const brief = buildJobBrief(design);
  expect(brief.quality).toBe("detailed"); expect(brief.requirements.length).toBeGreaterThanOrEqual(4);
  expect(brief.requirements.some(r => r.kind === "qualification")).toBe(true);
  expect(brief.requirements.every(r => design.description.includes(r.text))).toBe(true);
  expect(brief.requirements.map(r => r.text).join(" ")).not.toMatch(/dental|salary|paid time|thoughtful software|submit your/i);
  expect(brief.fingerprint).toBe(jobFingerprint(design));
  expect(buildJobBrief(sales).fingerprint).not.toBe(brief.fingerprint);
});

test("same candidate and title produce different resumes, letters and prep for different duties", () => {
  const designApp = localApplication(profile, design); const salesApp = localApplication(profile, sales);
  const designPrep = localInterviewGuide(profile, design); const salesPrep = localInterviewGuide(profile, sales);
  expect(designApp.tailoredResume).not.toBe(salesApp.tailoredResume);
  expect(designApp.coverLetter).not.toBe(salesApp.coverLetter);
  expect(designPrep.content).not.toBe(salesPrep.content);
  expect(designApp.report.jobBrief?.fingerprint).toBe(designPrep.context.jobBrief.fingerprint);
  expect(salesApp.report.jobBrief?.fingerprint).toBe(salesPrep.context.jobBrief.fingerprint);
  expect(designApp.coverLetter).toContain("Design accessible component patterns");
  expect(salesApp.coverLetter).toMatch(/renewal|Salesforce|recurring revenue/i);
  expect(designPrep.context.interview!.questions.map(q => q.question).join(" ")).toMatch(/Figma|accessib|usability/i);
  expect(designPrep.context.interview!.questions.map(q => q.question).join(" ")).not.toMatch(/Salesforce|pipeline forecasts/i);
  expect(salesPrep.context.interview!.questions.map(q => q.question).join(" ")).toMatch(/renewal|Salesforce|recurring revenue/i);
  expect(salesPrep.context.interview!.questions.map(q => q.question).join(" ")).not.toMatch(/Figma|usability/i);
  expect(profile.resume).toContain("Increased recurring revenue by 20%");
  expect(designApp.report.sourceResume).toBe(profile.resume);
});

test("every interview question, follow-up group and employer question belongs to the selected posting", () => {
  for (const job of [design, sales]) {
    const prep = localInterviewGuide(profile, job);
    expect(prep.context.interview!.questions).toHaveLength(8);
    expect(new Set(prep.context.interview!.questions.map(q => q.requirementId)).size).toBeGreaterThanOrEqual(4);
    for (const question of prep.context.interview!.questions) {
      const source = prep.context.jobBrief.requirements.find(r => r.id === question.requirementId);
      expect(source).toBeTruthy(); expect(groundedInRequirement(question.question, source!)).toBe(true);
      expect(prep.content).toContain(`From the posting: ${source!.text}`);
      expect(question.answerFocus.length).toBeGreaterThanOrEqual(2);
      expect(question.followUps.length).toBeGreaterThan(0);
      if (question.evidence) expect((question.evidence.source === "master" ? profile.resume : profile.achievements || "")).toContain(question.evidence.quote);
    }
    for (const question of prep.context.interview!.questionsToAsk) expect(groundedInRequirement(question.question, prep.context.jobBrief.requirements.find(r => r.id === question.requirementId)!)).toBe(true);
    expect(prep.content).not.toContain("1. Walk me through a project relevant to this role.");
    expect(prep.content).not.toContain("What are the next steps?");
  }
});

test("limited descriptions stay limited and missing descriptions do not create imaginary interview topics", () => {
  const limited = { ...design, description: "Conduct usability testing to validate accessible customer workflows." };
  expect(buildJobBrief(limited).quality).toBe("limited");
  const guide = localInterviewGuide(profile, limited);
  expect(guide.context.interview!.questions).toHaveLength(3);
  expect(guide.context.interview!.warnings.length).toBeGreaterThan(0);
  const missing = { ...design, description: "We are hiring! Apply today." };
  expect(() => requireJobBrief(missing)).toThrow(/fuller description/);
  expect(() => localInterviewGuide(profile, missing)).toThrow(/fuller description/);
  expect(() => localApplication(profile, missing)).toThrow(/fuller description/);
  const noResume = localInterviewGuide({ ...profile, resume: "", skills: "", achievements: "" }, design);
  expect(noResume.context.interview!.questions.every(q => q.evidence === null)).toBe(true);
  expect(noResume.content).toContain("No directly matching source example was found");
});

test("generic or unrelated model questions are replaced with grounded questions instead of being published", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  const brief = buildJobBrief(design); let sent: Record<string, unknown> = {};
  global.fetch = async (_url, options) => {
    sent = JSON.parse(String(options?.body));
    expect(sent.response_format).toEqual({ type: "json_object" });
    return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify({ questions: [
      { requirementId: brief.requirements[0].id, category: "Experience & evidence", question: "Tell me about your strengths and explain why you want this job at this company.", followUps: ["What are your long-term career plans?"], answerFocus: ["Discuss your general background and motivation.", "Talk about your personal interests and ambitions."] },
      { requirementId: "invented-requirement", category: "Role-specific scenario", question: "How would you build a warehouse inventory platform using robotics and sensor fusion?", followUps: ["How would you manage the warehouse floor?"], answerFocus: ["Discuss robotics integration and automation.", "Explain warehouse scheduling and staffing."] },
    ], questionsToAsk: [{ requirementId: brief.requirements[0].id, question: "What is the next interview stage and how long does your general hiring process take?" }] }) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const result = await interviewWithNemotron(profile, design, async () => {});
    expect(result.context.mode).toBe("mixed"); expect(result.context.interview!.questions).toHaveLength(8);
    expect(result.content).not.toMatch(/warehouse|robotics|long-term career plans|next interview stage/);
    expect(result.context.interview!.warnings.some(w => w.includes("replaced"))).toBe(true);
    const messages = sent.messages as { role: string; content: string }[];
    const payload = JSON.parse(messages.find(m => m.role === "user")!.content);
    expect(payload.jobBrief.fingerprint).toBe(brief.fingerprint);
    expect(payload.questionSlots).toHaveLength(8);
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});


test("broken Nemotron JSON is repaired and validated against its response schema", () => {
  const schema = z.object({ questions: z.array(z.string()), next: z.string() });
  const malformed = `Here is the result: {"questions":["Describe a task based question?" "Explain the relevant tradeoff?",],"next":"review"}`;
  expect(parseModelJson(malformed, schema, "Interview Coach")).toEqual({ questions: ["Describe a task based question?", "Explain the relevant tradeoff?"], next: "review" });
});

test("Nemotron interview timeouts fall back to the selected job's questions", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  global.fetch = async () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); };
  try {
    const result = await interviewWithNemotron(profile, design, async () => {});
    expect(result.context.mode).toBe("local");
    expect(result.context.interview?.questions[0].question).toContain("accessible component patterns");
    expect(result.context.interview?.warnings.some(warning => /took longer|timeout/i.test(warning))).toBe(true);
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});


test("draft-generation NVIDIA timeout falls back to truthful local content instead of failing", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  global.fetch = async () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); };
  try {
    const brief = buildJobBrief(sales);
    const result = await tailorApplicationWithFallback(profile, sales, brief, async () => {});
    expect(result.report.mode).toBe("mixed");
    expect(result.tailoredResume).toContain("Market Lane");
    expect(result.coverLetter).toContain("Salesforce CRM");
    expect(result.report.warnings.some(warning => /took longer/i.test(warning))).toBe(true);
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});

test("invalid NVIDIA JSON also produces labeled, job-specific interview prep", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  global.fetch = async () => new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: "{\"questions\":[\"missing comma\" \"second entry\"], corrupted}" } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const result = await interviewWithNemotron(profile, design, async () => {});
    expect(result.context.mode).toBe("local");
    expect(result.content).toContain("Design accessible component patterns");
    expect(result.context.interview!.warnings.some(warning => /incomplete structured output/i.test(warning))).toBe(true);
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});


test("resume and cover-letter generation falls back to job-grounded local documents when Nemotron times out", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  global.fetch = async () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); };
  try {
    const brief = buildJobBrief(sales);
    const result = await tailorApplicationWithFallback(profile, sales, brief, async () => {});
    expect(result.report.mode).toBe("mixed");
    expect(result.tailoredResume).toContain("Market Lane");
    expect(result.coverLetter).toContain("Salesforce CRM");
    expect(result.report.warnings.some(warning => /took longer/i.test(warning))).toBe(true);
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});

test("interview JSON with a missing array comma is repaired then job-grounded schema validated", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  const brief = buildJobBrief(design); let requestBody: Record<string, unknown> = {};
  global.fetch = async (_url, options) => {
    requestBody = JSON.parse(String(options?.body));
    const first = brief.requirements[0]; const second = brief.requirements[1];
    const malformed = `{"questions":[{"requirementId":"${first.id}","category":"Experience & evidence","question":"The ${first.text.replace(/"/g, "'")} How did you do it?","followUps":["How did you measure it?"],"answerFocus":["Explain the real task and methods used.","Describe a verified result and your personal contribution."]} {"requirementId":"${second.id}","category":"Role-specific scenario","question":"At ${brief.company}, how would you approach ${second.text.replace(/"/g, "'")} in practice?","followUps":["Which users or constraints matter?"],"answerFocus":["Outline a practical first step.","Explain a trade-off and how you would verify the result."]}],"questionsToAsk":[{"requirementId":"${brief.requirements[0].id}","question":"Your posting highlights ${brief.requirements[0].text.replace(/"/g, "'")} . How does the team currently approach this work?"}]}`;
    return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: malformed } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const result = await interviewWithNemotron(profile, design, async () => {});
    expect(requestBody.response_format).toEqual({ type: "json_object" });
    expect(result.context.interview!.questions).toHaveLength(8);
    expect(result.context.mode).toBe("mixed");
    expect(result.context.interview!.warnings.some(warning => /replaced/i.test(warning))).toBe(true);
    expect(result.content).toContain("accessible");
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});


test("a slow application writer keeps the same job brief and completes with visible local-mode warnings", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  global.fetch = async () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); };
  try {
    const brief = buildJobBrief(design);
    const result = await tailorApplicationWithFallback(profile, design, brief, async () => {});
    expect(result.report.mode).toBe("mixed");
    expect(result.report.jobBrief?.fingerprint).toBe(brief.fingerprint);
    expect(result.report.warnings.some(warning => warning.includes("local evidence selection"))).toBe(false);
    expect(result.report.warnings.some(warning => /Nemotron took longer/i.test(warning))).toBe(true);
    expect(result.tailoredResume).toContain("accessible components");
    expect(result.coverLetter).toContain("Design accessible component patterns");
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});
