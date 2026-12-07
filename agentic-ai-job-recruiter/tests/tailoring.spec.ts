import { test, expect } from "@playwright/test";
import { localApplication, parseMasterResume, stripDocument, unsupportedNumbers, documentFilename, documentIssues, relevantSkills, achievementEvidence } from "@/lib/documents";
import { tailorWithNemotron } from "@/lib/resume-agent";
import { matchesSearchLocation, jobGeography, tnAssessment } from "@/lib/geography";
import { extractSalary, formatPay } from "@/lib/compensation";
import { renderPdf, renderDocx } from "@/lib/export-document";
import { fetchBoard } from "@/lib/discovery";
import type { Job, Profile, Workspace } from "@/lib/types";

test.use({ baseURL: "http://localhost:3000" });
test.setTimeout(90000);
const master = `Jordan Lee
Toronto, ON, Canada
jordan.lee@gmail.com

PROFESSIONAL SUMMARY
Account manager with experience in customer relationships and business growth.

SKILLS
Client relationships, CRM, Account planning, Sales, Customer retention

WORK EXPERIENCE
Account Manager | Northstar | 2021–Present
- Increased annual recurring revenue by 18% in 2023 through structured account reviews.
- Reduced onboarding time from 10 to 7 days by coordinating customer handoffs.
- Maintained CRM data quality and tracked renewal opportunities.

Sales Associate | Maple Retail | 2018–2021
- Served 40 customers daily and coordinated product demonstrations.
- Maintained accurate inventory records.

EDUCATION
Bachelor of Commerce | York University | 2018`;
const profile: Profile = { name: "Jordan Lee", email: "jordan.lee@gmail.com", phone: "", linkedin: "", headline: "Account Manager", location: "Toronto, ON, Canada", targetRoles: "Account Manager", skills: "Client relationships, CRM, Account planning, Sales, Customer retention", experience: "5 years", resume: master, portfolio: "", salaryMin: 100000, salaryMax: 160000, salaryCurrency: "CAD", workStyle: "Remote or hybrid", residenceCountry: "CA", citizenship: "CA", targetCountries: ["CA"], excludeUS: true, includeUnknownLocations: false, considerTN: false, achievements: "Northstar / Account Manager | Increased renewal revenue by 12% in 2024 through quarterly customer reviews." };
const job: Job = { id: "test-job", title: "Senior Account Manager", company: "Example Employer", location: "Toronto, Canada", workplace: "Hybrid", employment: "Full-time", salary: "CAD 100,000 – 140,000 / year", tags: [], score: 80, reason: "", source: "Test", url: "https://example.com/jobs/test", description: "Lead customer relationships, plan renewals, maintain CRM quality, and support annual recurring revenue growth. Coordinate customer onboarding and account planning.", demo: false, saved: false, hidden: false, createdAt: new Date().toISOString() };

test("local tailoring preserves roles, results and the master without duplicating its body", () => {
  const before = profile.resume;
  const parsed = parseMasterResume(master); expect(parsed.roles).toHaveLength(2);
  const result = localApplication(profile, job);
  expect(profile.resume).toBe(before);
  expect(result.tailoredResume).not.toBe(master);
  expect(result.tailoredResume.match(/Jordan Lee/g)).toHaveLength(1);
  expect(result.tailoredResume.match(/^WORK EXPERIENCE$/gm)).toHaveLength(1);
  expect(result.tailoredResume).toContain("18%"); expect(result.tailoredResume).toContain("12%");
  expect(result.tailoredResume.indexOf("Northstar")).toBeLessThan(result.tailoredResume.indexOf("Maple Retail"));
  expect(result.tailoredResume.split("Sales Associate | Maple Retail")[1]).not.toContain("12%");
  expect(result.tailoredResume).not.toMatch(/\[|x%|EXAMPLE RESUME|STARTER TEMPLATE|here is a/i);
  expect(relevantSkills({ ...profile, skills: "CRM, Sales, sales, crm" }, job).filter(s => s.toLowerCase() === "sales")).toHaveLength(1);
  const otherEmployer = { ...parsed.roles[0], header: "Account Manager | Other Company | 2018–2021" };
  expect(achievementEvidence(profile, otherEmployer)).toEqual([]);
  expect(result.report.mode).toBe("local"); expect(result.report.sourceResume).toBe(master);
  expect(result.report.evidence.find(e => e.text.includes("12%"))?.source).toBe("achievements");
  expect(unsupportedNumbers(result.tailoredResume, master + profile.achievements)).toEqual([]);
});

test("Canadian geography is not California; remote and TN require separate checks", () => {
  const us = { ...job, title: "Senior Software Engineer", location: "Remote — United States only", workplace: "Remote", description: "Design software systems. Requires a relevant engineering degree and software engineering experience." };
  expect(jobGeography({ ...job, location: "San Francisco, CA" }).countries).toEqual(["US"]);
  expect(jobGeography({ ...job, location: "London, Ontario" }).countries).toEqual(["CA"]);
  expect(matchesSearchLocation(us, profile)).toBe(false);
  expect(matchesSearchLocation(job, profile)).toBe(true);
  expect(matchesSearchLocation({ ...job, location: "Remote", workplace: "Remote", description: "A remote role with unspecified hiring countries." }, profile)).toBe(false);
  expect(matchesSearchLocation({ ...job, location: "Remote — Worldwide", workplace: "Remote" }, profile)).toBe(true);
  expect(matchesSearchLocation({ ...job, location: "Unknown" }, { ...profile, targetCountries: [], excludeUS: true })).toBe(false);
  const canadian = { ...profile, considerTN: true };
  expect(tnAssessment(us, canadian).possible).toBe(true);
  expect(matchesSearchLocation(us, canadian)).toBe(true);
  expect(tnAssessment(us, { ...canadian, citizenship: "other" }).possible).toBe(false);
  expect(tnAssessment({ ...us, title: "Sales Manager" }, canadian).possible).toBe(false);
  expect(tnAssessment({ ...us, description: us.description + " We do not offer visa sponsorship." }, canadian).possible).toBe(false);
  expect(tnAssessment(us, canadian).label).toContain("review required");
});

test("currency and period are not silently converted to U.S. dollars", () => {
  expect(extractSalary("Annual base salary: CAD $120,000 - $155,000 per year.")).toBe("CAD 120,000 – 155,000 / year");
  expect(extractSalary("Pay: £45k – £60k annually")).toBe("GBP 45,000 – 60,000 / year");
  expect(extractSalary("Hourly salary CAD $30 - $45 per hour")).toBe("CAD 30 – 45 / hour");
  expect(extractSalary("We require 5-8 years of experience.")).toBe("");
  expect(extractSalary("Canada-based roles only: The annual base salary for this role is between $105,000 CAD and $147,000 CAD.")).toBe("CAD 105,000 – 147,000 / year");
  expect(extractSalary("Annual pay is $113,000 USD and $158,000 USD. Canada annual pay is $105,000 CAD and $147,000 CAD.")).toContain("CAD 105,000 – 147,000 / year");
  expect(formatPay(140000, 170000, "CAD", "year")).not.toContain("USD");
});

test("clean documents and proper filenames", () => {
  expect(stripDocument("Here is a draft cover letter based on your resume. Please review it.\n\nDear Team,\n\nThank you.\nJordan Lee\n\nPlease review before submitting.")).toBe("Dear Team,\n\nThank you.\nJordan Lee");
  expect(documentFilename("Jordan Lee", "North / Star", "Account Manager", "resume", "pdf")).toBe("Jordan_Lee_North_Star_Account_Manager_Resume.pdf");
  expect(unsupportedNumbers("Increased sales 95%", "Increased sales 18%")).toEqual(["95%"]);
  expect(documentIssues("Jordan Lee\nToronto | jordan.lee@gmail.com | +1 555 555 1234 | https://jordanlee.design")).toEqual([]);
});

test("Nemotron workflow validates every bullet against same-role source records", async () => {
  const originalFetch = global.fetch; const previousKey = process.env.NVIDIA_API_KEY; process.env.NVIDIA_API_KEY = "test-only-no-network";
  const replies = [
    { requirements: [{ requirementId: "job-1", requirement: "Customer revenue growth", evidenceIds: ["role-1-m1"], connection: "Recurring-revenue work transfers to account growth." }], gaps: ["No verified enterprise account size provided."], questions: ["Northstar: what was the baseline and period of the revenue increase?"] },
    { summary: "Account manager experienced in customer relationships and revenue growth.", coverLetter: "Dear Example Employer hiring team,\n\nI am applying for the Senior Account Manager role. I increased annual recurring revenue by 18% in 2023 through structured account reviews and would welcome a discussion of the role.\n\nJordan Lee", roles: [
      { id: "role-1", bullets: [
        { text: "Grew annual recurring revenue by 18% in 2023 through structured account reviews.", evidenceIds: ["role-1-m1"], requirementId: "job-1", requirement: "Revenue growth", connection: "Shows measurable account growth using customer reviews." },
        { text: "Grew company sales by 95% in one year.", evidenceIds: ["role-1-m1"], requirementId: "job-1", requirement: "Sales growth", connection: "Invalid invented metric." },
      ] },
      { id: "role-2", bullets: [{ text: "Increased annual recurring revenue by 18% in 2023.", evidenceIds: ["role-1-m1"], requirementId: "job-1", requirement: "Sales", connection: "Invalid cross-employer assignment." }] },
    ] },
  ];
  let calls = 0;
  global.fetch = async () => new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(replies[calls++]) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const result = await tailorWithNemotron(profile, job, async () => {});
    expect(calls).toBe(2); expect(result.report.mode).toBe("nemotron");
    expect(result.tailoredResume).toContain("Grew annual recurring revenue by 18%");
    expect(result.tailoredResume).not.toContain("95%");
    expect(result.tailoredResume.split("Sales Associate | Maple Retail")[1]).not.toContain("18%");
    expect(result.report.warnings.some(w => w.includes("excluded"))).toBe(true);
    expect(result.report.questions).toHaveLength(1); expect(result.tailoredResume).not.toContain("baseline");
    expect(result.report.sourceResume).toBe(master);
  } finally { global.fetch = originalFetch; if (previousKey === undefined) delete process.env.NVIDIA_API_KEY; else process.env.NVIDIA_API_KEY = previousKey; }
});

test("PDF and Word are actual document files with a human-readable layout", async () => {
  const result = localApplication(profile, job);
  const options = { name: profile.name, title: "Jordan Lee – Example Employer Resume", kind: "resume", content: result.tailoredResume, paper: "LETTER" as const };
  const pdf = await renderPdf(options); expect(pdf.subarray(0, 5).toString()).toBe("%PDF-"); expect(pdf.length).toBeGreaterThan(3000);
  const docx = await renderDocx(options); expect(docx.subarray(0, 2).toString()).toBe("PK"); expect(docx.length).toBeGreaterThan(3000);
});

test("export API names application documents and includes current editor text", async ({ request }) => {
  const data = await (await request.get("/api/workspace")).json() as Workspace;
  const app = data.applications.find(a => a.tailoredResume); expect(app).toBeTruthy();
  const response = await request.post("/api/documents/export", { data: { applicationId: app!.id, kind: "resume", format: "pdf", content: master } });
  expect(response.status()).toBe(200); expect(response.headers()["content-type"]).toBe("application/pdf"); expect(response.headers()["content-disposition"]).toMatch(/_Resume\.pdf/);
  expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const word = await request.post("/api/documents/export", { data: { applicationId: app!.id, kind: "cover_letter", format: "docx" } });
  expect(word.status()).toBe(200); expect(word.headers()["content-disposition"]).toMatch(/_Cover_Letter\.docx/);
  expect((await word.body()).subarray(0, 2).toString()).toBe("PK");
  const missing = await request.post("/api/documents/export", { data: { applicationId: "no-such-application", kind: "resume", format: "pdf" } }); expect(missing.status()).toBe(400);
});

test("Canada source finds live jobs without including U.S.-only remote roles", async () => {
  const roles = await fetchBoard({ provider: "ashby", slug: "1password" }, { ...profile, targetRoles: "Engineer", skills: "Software engineering, Python, TypeScript", headline: "Software Engineer" }, false);
  expect(roles.length).toBeGreaterThan(0);
  expect(roles.every(role => matchesSearchLocation(role, profile))).toBe(true);
  expect(roles.every(role => jobGeography(role).countries.includes("CA") || jobGeography(role).worldwide)).toBe(true);
  expect(roles.some(role => /CAD|USD/.test(role.salary))).toBe(true);
  expect(roles.every(role => !role.salary.startsWith("Est."))).toBe(true);
});
