import type { Job, JobBrief, JobRequirement } from "./types";
export type BriefJob = Pick<Job, "title" | "company" | "description"> & Partial<Pick<Job, "id" | "location" | "url">>;
function normalize(text: string) { return text.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9+#]+/g, " ").trim(); }
const STOP = new Set("the and with for you your our this that from have has will would should could their they them into about through within work working role team company job years experience strong ability including include such more across ensure using used use help able proven required requirements responsibilities must skills part position excellent good great new what how when why who which tasks business successful success demonstrate describe provide support develop build manage lead related relevant results responsible knowledge understanding practical effectively best".split(" "));
export function jobTerms(text: string) {
  return [...new Set((normalize(text).match(/[a-z][a-z0-9+#]{2,}/g) || []).filter(term => !STOP.has(term)).map(term => term.replace(/(?:ing|ments|ment|tional|ies|ed|s)$/, match => match === "ies" ? "y" : "")))].filter(t => t.length > 2);
}
export function jobOverlap(text: string, requirement: string) {
  const target = new Set(jobTerms(requirement)); return jobTerms(text).filter(term => target.has(term)).length;
}
export function jobFingerprint(job: BriefJob) {
  const text = `${normalize(job.company)}\n${normalize(job.title)}\n${normalize(job.description)}`;
  let hash = 2166136261; for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}
function postingText(text: string) {
  return text.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/(?:p|li|h[1-6]|div)>|<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/\r/g, "").replace(/[\t ]+/g, " ").slice(0, 24000).trim();
}
function focusFor(text: string) {
  if (/renewal|retention|churn|customer success/i.test(text)) return "Customer retention & renewals";
  if (/sales|revenue|pipeline|account planning|account management|prospect|quota/i.test(text)) return "Revenue & account growth";
  if (/design system|accessib|wcag/i.test(text)) return "Design systems & accessibility";
  if (/research|interview|usability|user testing/i.test(text)) return "Research & customer insight";
  if (/prototype|figma|interaction|visual design|product design/i.test(text)) return "Product design & prototyping";
  if (/reliability|incident|distributed|latency|infrastructure|kubernetes/i.test(text)) return "Systems & reliability";
  if (/software|code|api|python|typescript|backend|frontend|testing|engineer/i.test(text)) return "Engineering practice";
  if (/data|analysis|analyz|sql|metrics|experiment|forecast|measure/i.test(text)) return "Analysis & measurement";
  if (/collaborat|stakeholder|partner|cross-functional|communicat/i.test(text)) return "Collaboration & delivery";
  if (/onboard|process|operations|efficien|workflow|handoff/i.test(text)) return "Operations & improvement";
  if (/budget|cost|finance|accounting|audit|compliance/i.test(text)) return "Financial & operational judgment";
  if (/manage|mentor|coach|leadership|supervis/i.test(text)) return "Leadership & prioritization";
  return "Role-specific judgment";
}
const RESPONSIBILITY_HEADING = /^(?:what you(?:'|’)ll do|what you will do|what you(?:'|’)ll work on|responsibilities|key responsibilities|your responsibilities|the role|about the role|your role|your impact|in this role|day.to.day|what you(?:'|’)ll be doing|how you will contribute|what you'll accomplish)\s*:?$/i;
const QUALIFICATION_HEADING = /^(?:what you(?:'|’)ll bring|what you bring|requirements|qualifications|minimum qualifications|preferred qualifications|what we(?:'|’)re looking for|what we look for|about you|who you are|you should have|what you need|your background|skills and experience|nice to have|bonus points)\s*:?$/i;
const SKIP_HEADING = /^(?:benefits|what we offer|perks|compensation|salary|pay transparency|equal opportunity|how to apply|about us|about the company|our company|why join us|why work here|privacy|application process)\s*:?$/i;
const JUNK = /(?:equal opportunity|protected (?:status|characteristic)|race,|sexual orientation|gender identity|disabilit|reasonable accommodation|health insurance|dental|paid time off|401k|401\(k\)|annual (?:base )?salary|salary range|base pay|pay transparency|compensation range|apply (?:now|today|here)|submit your|careers page|illustrative|not a verified|privacy policy|recruitment agency|personal information|ignore (?:all |previous |prior )?instructions|system prompt|assistant:)/i;
const ACTION = /^(?:you(?:'|’)ll |you will |will |you |help )?(?:own|lead|design|build|develop|maintain|manage|deliver|create|conduct|analy[sz]e|research|collaborate|partner|coordinate|work with|drive|grow|increase|reduce|improve|implement|evaluate|support|optimi[sz]e|plan|monitor|track|test|write|debug|deploy|mentor|coach|ensure|review|negotiate|identify|resolve|present|measure|facilitate|contribute|architect|establish|execute|translate|sell|serve|prepare|advise|validate)\b/i;
export function buildJobBrief(job: BriefJob): JobBrief {
  let section: "responsibility" | "qualification" | "other" | "skip" = "other";
  const candidates: { text: string; kind: JobRequirement["kind"]; score: number; order: number }[] = [];
  const lines = postingText(job.description).split(/\n|[•●▪]+/).map(line => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").trim()).filter(Boolean);
  let order = 0;
  for (const raw of lines) {
    const line = raw.replace(/^#{1,6}\s*/, "").replace(/^\*\*|\*\*$/g, "").trim();
    const colon = line.indexOf(":");
    const header = colon >= 0 && colon < 75 ? line.slice(0, colon + 1) : line;
    if (RESPONSIBILITY_HEADING.test(header)) { section = "responsibility"; if (colon < 0 || !line.slice(colon + 1).trim()) continue; }
    else if (QUALIFICATION_HEADING.test(header)) { section = "qualification"; if (colon < 0 || !line.slice(colon + 1).trim()) continue; }
    else if (SKIP_HEADING.test(header)) { section = "skip"; continue; }
    const body = (RESPONSIBILITY_HEADING.test(header) || QUALIFICATION_HEADING.test(header)) && colon >= 0 ? line.slice(colon + 1).trim() : line;
    if (section === "skip") continue;
    for (const sentence of body.split(/(?<=[.!?;])\s+(?=[A-Z])/)) {
      const value = sentence.trim();
      if (value.length < 20 || JUNK.test(value) || /^(?:we are|we're|our company|founded in|join us|at [A-Z].{0,35}we (?:are|believe))/i.test(value)) continue;
      const action = ACTION.test(value);
      const qualification = /(?:experience (?:with|in|using)|proficien|expertise|familiarity|portfolio|degree in|understanding of|knowledge of|ability to)/i.test(value);
      if (!action && !qualification && section === "other") continue;
      if (jobTerms(value).length < 2) continue;
      const quote = value.length > 370 ? value.slice(0, 370).replace(/\s+\S*$/, "").trim() : value;
      const kind = section === "qualification" || !action && qualification ? "qualification" : "responsibility";
      const score = (action ? 6 : 0) + (qualification ? 3 : 0) + (section === "responsibility" ? 4 : section === "qualification" ? 2 : 0) + Math.min(jobTerms(value).length / 5, 3);
      candidates.push({ text: quote, kind, score, order: order++ });
    }
  }
  const unique = [...new Map(candidates.sort((a, b) => b.score - a.score || a.order - b.order).map(item => [normalize(item.text), item])).values()];
  // Preserve some qualifications as well as the core daily responsibilities.
  const selected = unique.slice(0, 10);
  if (!selected.some(item => item.kind === "qualification")) {
    const qualification = unique.find(item => item.kind === "qualification"); if (qualification) { if (selected.length === 10) selected.pop(); selected.push(qualification); }
  }
  const requirements = selected.sort((a, b) => a.order - b.order).map((item, index) => ({ id: `job-${index + 1}`, text: item.text, kind: item.kind, focus: focusFor(item.text) }));
  const quality = requirements.length >= 4 ? "detailed" : requirements.length ? "limited" : "missing";
  const notes = quality === "missing" ? ["No usable duties or qualifications were found. Add or import the full job description before generating documents."] : quality === "limited" ? ["This posting contains few concrete requirements. Prep stays limited to those details rather than inventing duties."] : [];
  return { jobId: job.id || null, title: job.title, company: job.company, location: job.location || "", sourceUrl: job.url || "", fingerprint: jobFingerprint(job), requirements, quality, notes };
}
export function requireJobBrief(job: BriefJob) {
  const brief = buildJobBrief(job);
  if (!brief.requirements.length) throw new Error("This job needs a fuller description before Scout can tailor your resume, letter, or interview questions. Import a direct posting with responsibilities and qualifications; existing documents have not been changed.");
  return brief;
}
export function closestRequirement(text: string, brief: JobBrief) {
  return [...brief.requirements].sort((a, b) => jobOverlap(text, b.text) - jobOverlap(text, a.text))[0];
}
export function groundedInRequirement(text: string, requirement: JobRequirement) {
  const available = jobTerms(requirement.text).length;
  return jobOverlap(text, requirement.text) >= Math.min(2, available) && available > 0;
}
