import type { Profile, ResumeEvidence, TailoringReport, JobBrief } from "./types";
import { buildJobBrief, closestRequirement, jobOverlap, requireJobBrief, type BriefJob } from "./job-brief";
type RoleJob = BriefJob;
export function normalizeText(text: string) { return text.normalize("NFKC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐–—]/g, "-").replace(/\s+/g, " ").trim().toLowerCase(); }
export function contentHash(text: string) { let hash = 2166136261; for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619); return (hash >>> 0).toString(16); }
const EXAMPLE_PATTERNS = [
  /^\s*EXAMPLE RESUME\b/im,
  /\bExample Studio\b/i,
  /replace with your own experience before using agents/i,
  /^\s*STARTER TEMPLATE\b/im,
  /^\s*EXAMPLE DRAFT\b/im,
];
// Placeholder contact details and template markers that must never reach an employer.
const PLACEHOLDER_PATTERNS = [
  /(?:^|[\s(,])(?:example|test|your\.?email|yourname|your\.?name|firstname\.?lastname|john\.?doe|jane\.?doe)[\w.+-]*@[\w.-]+\.[a-z]{2,}/i,
  /(?:^|[\s(,])[\w.+-]+@(?:example|test|yourdomain|domain|email)\.(?:com|org|net|test|dev|io)/i,
  /https?:\/\/(?:www\.)?(?:example|yourdomain|domain|yourwebsite)\.(?:com|org|net|test|dev|io)/i,
];
export interface ContentIssue { kind: "example" | "placeholder"; line: number; text: string }
/** Returns the exact lines that still contain sample or placeholder content, so the user can fix them precisely. */
export function findContentIssues(text: string): ContentIssue[] {
  const issues: ContentIssue[] = [];
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim(); if (!line) return;
    if (EXAMPLE_PATTERNS.some(pattern => pattern.test(line))) issues.push({ kind: "example", line: index + 1, text: line.slice(0, 180) });
    else if (PLACEHOLDER_PATTERNS.some(pattern => pattern.test(line))) issues.push({ kind: "placeholder", line: index + 1, text: line.slice(0, 180) });
  });
  return issues;
}
export function isExampleResume(text: string) { return EXAMPLE_PATTERNS.some(pattern => pattern.test(text)); }
export function hasPlaceholderContent(text: string) { return PLACEHOLDER_PATTERNS.some(pattern => pattern.test(text)); }
export function isUsableResume(text: string) { return !!text.trim() && !isExampleResume(text) && !hasPlaceholderContent(text); }
/** Returns a specific, actionable reason when source material is not safe to use externally. */
export function documentSourceWarning(text: string): string | null {
  const issues = findContentIssues(text);
  if (!issues.length) return null;
  const details = issues.slice(0, 4).map(issue => `line ${issue.line}: “${issue.text}”`).join("; ");
  const more = issues.length > 4 ? ` (+${issues.length - 4} more)` : "";
  const kind = issues[0].kind === "example" ? "Scout's example content" : "placeholder details";
  return `It still contains ${kind} — ${details}${more}. Replace those lines with your real information.`;
}
export function stripDocument(content: string | null | undefined) {
  let text = (content || "").replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/\r\n/g, "\n").replace(/[\u200b-\u200d\ufeff]/g, "").trim();
  text = text.replace(/^```(?:[\w-]+)?\s*\n?/, "").replace(/\n?```$/, "").trim();
  const lines = text.split("\n");
  const preamble = /^(?:here(?:'|’)s|here is|i(?:'|’)ve (?:prepared|drafted|written)|please (?:find|see|review)|below is|(?:tailored |updated |draft )?(?:cover letter|resume)\s*:)\b/i;
  while (lines.length && (!lines[0].trim() || preamble.test(lines[0].trim()))) lines.shift();
  while (lines.length && (!lines.at(-1)!.trim() || /^(?:please (?:review|fill in|replace|personalize)|let me know if|i hope this helps|note:.*(?:review|placeholder))/i.test(lines.at(-1)!.trim()))) lines.pop();
  return lines.join("\n").replace(/^\s*#{1,6}\s+/gm, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/^\s*[•●▪]\s*/gm, "- ").replace(/\n{3,}/g, "\n\n").trim();
}
export const SECTION_NAMES = /^(?:professional summary|summary|profile|career profile|objective|professional experience|work experience|employment history|work history|experience|education(?: and training)?|certifications?|licen[cs]es?|technical skills|core competencies|core skills|skills|selected achievements|achievements|selected projects|projects|volunteer experience|publications|languages)\s*:?$/i;
function canonicalSection(text: string) {
  const t = text.replace(/:$/, "").trim();
  if (/summary|profile|objective/i.test(t)) return "PROFESSIONAL SUMMARY";
  if (/experience|employment|work history/i.test(t)) return /volunteer/i.test(t) ? "VOLUNTEER EXPERIENCE" : "WORK EXPERIENCE";
  if (/skills|competencies/i.test(t)) return "SKILLS";
  return t.toUpperCase();
}
export interface MasterRole { id: string; header: string; sourceBody: string; bullets: string[]; endYear: number; sourceOrder: number }
export interface MasterSections { preamble: string[]; sections: { name: string; lines: string[] }[]; roles: MasterRole[]; warnings: string[] }
const dateLine = /(?:19|20)\d{2}\s*(?:[-–—]|to|\s*[-–—]?\s*(?:present|current|now))|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(?:19|20)\d{2}/i;
const actionLine = /^(?:[-•*]|increased|grew|raised|led|managed|built|created|designed|developed|implemented|delivered|reduced|worked|responsible|supported|collaborated|achieved|launched|improved|generated|sold|coordinated|facilitated|contributed)/i;
export function parseMasterResume(text: string): MasterSections {
  const clean = stripDocument(text).split("\n").filter(line => !/^\s*(?:EXAMPLE RESUME|STARTER TEMPLATE|EXAMPLE DRAFT)/i.test(line));
  const sections: MasterSections["sections"] = []; const preamble: string[] = [];
  for (const line of clean) {
    if (SECTION_NAMES.test(line.trim())) sections.push({ name: canonicalSection(line), lines: [] });
    else if (sections.length) sections[sections.length - 1].lines.push(line.trim()); else preamble.push(line.trim());
  }
  const experience = sections.filter(s => s.name === "WORK EXPERIENCE").flatMap(s => s.lines);
  const warnings: string[] = [];
  if (!experience.length && preamble.some(line => dateLine.test(line))) {
    const dateIndex = preamble.findIndex(line => dateLine.test(line));
    const start = Math.max(1, dateIndex - (/^(?:\w{3,9}\s+)?(?:19|20)\d{2}/.test(preamble[dateIndex]) ? 2 : 0));
    experience.push(...preamble.splice(start)); sections.push({ name: "WORK EXPERIENCE", lines: [...experience] });
    warnings.push("Your master resume has no standard Work Experience heading. Check how the roles were separated.");
  }
  const starts: number[] = [];
  for (let i = 0; i < experience.length; i++) {
    const line = experience[i];
    if (!line || line.length > 220 || actionLine.test(line) || !dateLine.test(line)) continue;
    let start = i;
    if (/^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}/i.test(line)) {
      for (let back = i - 1; back >= Math.max(0, i - 2); back--) {
        if (!experience[back] || actionLine.test(experience[back]) || experience[back].length > 130 || dateLine.test(experience[back])) break;
        start = back;
      }
    }
    if (starts.length === 0 || start > starts[starts.length - 1]) starts.push(start);
  }
  const roles: MasterRole[] = starts.map((start, i) => {
    const end = starts[i + 1] ?? experience.length;
    const lines = experience.slice(start, end);
    const dates = lines.findIndex(l => dateLine.test(l));
    const header = lines.slice(0, dates + 1).filter(Boolean).join("\n");
    const content = lines.slice(dates + 1).filter(Boolean);
    const bullets = content.flatMap(line => line.replace(/^\s*[-•*]\s*/, "").split(/(?<=[.!?])\s+(?=[A-Z])/)).filter(line => line.length > 8);
    const years = header.match(/(?:19|20)\d{2}/g) || [];
    return { id: `role-${i + 1}`, header, sourceBody: content.join("\n"), bullets, endYear: /present|current|now/i.test(header) ? 9999 : Number(years.at(-1) || 0), sourceOrder: i };
  }).sort((a, b) => b.endYear - a.endYear || a.sourceOrder - b.sourceOrder);
  if (!roles.length) warnings.push("No dated roles could be separated reliably. Add job title, employer, and dates on each role header for stronger tailoring.");
  return { preamble, sections, roles, warnings };
}
export function numericTokens(text: string) {
  return [...new Set((text.replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/percent(?:age)?/gi, "%").match(/\b\d+(?:\.\d+)?\s*(?:%|k\b|m\b|million\b|thousand\b)?/gi) || []).map(t => t.replace(/\s+/g, "").toLowerCase()))];
}
export function unsupportedNumbers(output: string, source: string) { const provided = new Set(numericTokens(source)); return numericTokens(output).filter(token => !provided.has(token)); }
export function documentIssues(text: string) {
  const issues: string[] = [];
  if (!text.trim()) issues.push("The document is empty.");
  if (/\[(?:add|insert|your|school|describe|name|email|portfolio|metric|x%)[^\]]*\]|\b(?:x|xx)\s*%|\b(?:increased|grew|raised|reduced)\s+[^\n]{0,30}\b(?:xyz|x percent)\b/i.test(text)) issues.push("Replace incomplete placeholders before submitting.");
  if (/^\s*(?:here is a|here's a|here’s a|please review|EXAMPLE RESUME|EXAMPLE DRAFT|STARTER TEMPLATE)/im.test(text)) issues.push("Remove drafting instructions or example notices from the document body.");
  if (isExampleResume(text)) issues.push("This document still contains Scout's example content. Replace those lines with your real work history.");
  if (hasPlaceholderContent(text)) issues.push("Replace placeholder contact details (such as an example.com address) before submitting.");
  if (/^\s*\|.+\|.*\|\s*$|\t{2,}/m.test(text)) issues.push("Use a single text column rather than a table.");
  if (text.split(/\s+/).length > 1300) issues.push("This is a long resume. Consider shortening less relevant bullets without removing key history.");
  return issues;
}
function words(text: string) { return new Set(normalizeText(text).match(/[a-z][a-z0-9+#-]{2,}/g) || []); }
export function relevance(text: string, job: RoleJob) {
  const brief = buildJobBrief(job);
  const scores = brief.requirements.map(requirement => jobOverlap(text, requirement.text));
  const strongest = Math.max(0, ...scores);
  const coverage = scores.filter(score => score > 0).length;
  return strongest * 3 + coverage + (strongest > 0 && /\d\s*%|\$\s*\d|\breduced|\bincreased|\bimproved|\bgrew/i.test(text) ? 1 : 0);
}
export function resumeContacts(profile: Profile, parsed: MasterSections) {
  const preamble = parsed.preamble.join(" ");
  const email = profile.email || preamble.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0] || "";
  const phone = preamble.match(/(?:\+\d{1,3}[ .-]?)?(?:\(\d{3}\)|\b\d{3})[ .-]\d{3}[ .-]\d{4}\b/)?.[0] || "";
  const portfolio = profile.portfolio || preamble.match(/https:\/\/[^\s|·]+/)?.[0] || "";
  return [profile.location, phone, email, portfolio, profile.linkedin].filter(Boolean).join(" | ");
}
export function relevantSkills(profile: Profile, job: RoleJob, parsed = parseMasterResume(profile.resume)) {
  const raw = [...(profile.skills || "").split(/[,;\n]+/), ...parsed.sections.filter(s => s.name === "SKILLS").flatMap(s => s.lines).flatMap(s => s.split(/[,;·|]+/))]
    .map(s => s.replace(/^[-•]\s*/, "").replace(/[.;:,]+$/, "").trim()).filter(s => s && s.length < 110);
  const unique = new Map<string, string>();
  for (const skill of raw) if (!unique.has(normalizeText(skill))) unique.set(normalizeText(skill), skill);
  return [...unique.values()].sort((a, b) => relevance(b, job) - relevance(a, job)).slice(0, 18);
}
export function achievementEvidence(profile: Profile, role: MasterRole) {
  const titleWords = /\b(manager|director|engineer|designer|associate|analyst|consultant|specialist|coordinator|developer|assistant|nurse|architect|technician|officer|founder|owner|president|lead|intern)\b/i;
  const parts = role.header.split(/[\n|·]+/).map(part => part.trim()).filter(part => part && !dateLine.test(part));
  let employer = parts.find(part => !titleWords.test(part));
  if (!employer) employer = role.header.match(/\bat\s+(.+?)(?:\s*[(|·]|\s+(?:19|20)\d{2}|$)/i)?.[1]?.trim();
  // Ambiguous employer headers are not a reason to borrow another role's results.
  if (!employer) return [];
  const ignored = new Set(["inc", "ltd", "llc", "corp", "company", "the", "and", "limited", "corporation"]);
  const employerWords = [...words(employer)].filter(word => !ignored.has(word));
  return (profile.achievements || "").split("\n").filter(line => line.trim()).filter(line => {
    const employerLabel = line.split("|")[0].split("/")[0];
    const labelWords = words(employerLabel);
    return line.includes("|") && employerWords.length > 0 && employerWords.every(word => labelWords.has(word));
  }).map(line => ({ quote: line.trim(), text: line.split("|").slice(1).join(" — ").trim() })).filter(item => item.text && !/\[.+\]/.test(item.text));
}
export function localApplication(profile: Profile, job: RoleJob, brief: JobBrief = requireJobBrief(job)) {
  const parsed = parseMasterResume(profile.resume); const skills = relevantSkills(profile, job, parsed);
  const evidence: ResumeEvidence[] = []; const questions: string[] = [];
  const roleTexts = parsed.roles.map(role => {
    const items = [
      ...role.bullets.map(text => ({ quote: text, text, source: "master" as const })),
      ...achievementEvidence(profile, role).map(item => ({ ...item, source: "achievements" as const })),
    ].filter(item => item.text.length > 8).sort((a, b) => relevance(b.text, job) - relevance(a.text, job));
    const selected = [...new Map(items.map(item => [normalizeText(item.text), item])).values()].slice(0, 5);
    for (const item of selected) {
      const requirement = closestRequirement(item.text, brief);
      const overlap = jobOverlap(item.text, requirement.text);
      evidence.push({ role: role.header, requirement: requirement.text, text: item.text, sourceQuote: item.quote, source: item.source, connection: overlap ? `Prioritized for ${requirement.focus.toLowerCase()} using the quoted requirement. Local mode retains your factual wording; verify whether the experience is direct or transferable.` : "Historical experience retained for completeness. No direct textual link to this requirement was established; do not claim a match without supporting evidence." });
    }
    if (!selected.some(item => /\d.*%|\$\s*\d|\d.*(?:customers|clients|hours|revenue|sales)/i.test(item.text))) questions.push(`${role.header.replace(/\n/g, " · ")}: what verified result can you add—revenue, sales growth, time saved, clients served, or delivery volume? Include the time period and your contribution.`);
    return `${role.header}\n${selected.map(item => "- " + item.text.replace(/\n/g, " ")).join("\n")}`;
  });
  const matched = skills.filter(skill => brief.requirements.some(requirement => jobOverlap(skill, requirement.text) > 0));
  const focusSkills = (matched.length ? matched : skills).slice(0, 5);
  const summary = [profile.headline, focusSkills.length ? `Relevant strengths: ${focusSkills.join(", ")}.` : "", `Targeting the ${brief.title} opportunity at ${brief.company}.`].filter(Boolean).join(". ").replace(/\.\./g, ".");
  const otherSections = parsed.sections.filter(s => !["PROFESSIONAL SUMMARY", "SKILLS", "WORK EXPERIENCE"].includes(s.name));
  const fallbackExperience = parsed.sections.filter(s => s.name === "WORK EXPERIENCE").flatMap(s => s.lines).join("\n").trim();
  const experience = roleTexts.length ? roleTexts.join("\n\n") : fallbackExperience;
  if (!roleTexts.length && !experience) throw new Error("Add your work experience to the master resume with a WORK EXPERIENCE heading, job titles, employers, and dates before generating an application.");
  const tailoredResume = [profile.name, resumeContacts(profile, parsed), "", "PROFESSIONAL SUMMARY", summary, "", ...(skills.length ? ["SKILLS", skills.join(", "), ""] : []), "WORK EXPERIENCE", experience, ...otherSections.flatMap(s => ["", s.name, ...s.lines])].join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const used = new Set<string>();
  const connections = brief.requirements.map(requirement => {
    const best = evidence.filter(item => !used.has(item.sourceQuote) && jobOverlap(item.text, requirement.text) > 0).sort((a, b) => jobOverlap(b.text, requirement.text) - jobOverlap(a.text, requirement.text))[0];
    if (best) used.add(best.sourceQuote);
    return { requirement, evidence: best };
  }).filter(item => item.evidence).slice(0, 3);
  const coverParagraphs = connections.map(item => `Your posting emphasizes “${item.requirement.text.replace(/[.;]$/, "") }”. In my role ${item.evidence!.role.replace(/\n/g, " · ")}, my experience included: ${item.evidence!.text}`);
  const coverLetter = `Dear ${job.company} hiring team,\n\nI am applying for the ${job.title} position.${matched.length ? ` Relevant strengths I would bring include ${matched.slice(0, 4).join(", ")}.` : ""}\n\n${coverParagraphs.length ? coverParagraphs.join("\n\n") : `The responsibility to “${brief.requirements[0].text.replace(/[.;]$/, "") }” is one I would welcome the opportunity to discuss in relation to my background.`}\n\nThank you for considering my application. I would welcome a conversation about how my experience could contribute to ${job.company} in this role.\n\n${profile.name}`;
  const gaps = brief.requirements.filter(requirement => !evidence.some(item => jobOverlap(item.text, requirement.text) >= 2)).slice(0, 6).map(requirement => `Direct experience is not established by local source matching for: ${requirement.text}`);
  const report: TailoringReport = { mode: "local", generatedAt: new Date().toISOString(), sourceResume: profile.resume, sourceAchievements: profile.achievements || "", resumeHash: contentHash(tailoredResume), letterHash: contentHash(coverLetter), matchedKeywords: matched, jobBrief: brief, gaps, questions: questions.slice(0, 6), evidence,
    changes: ["Used the selected job’s responsibilities and qualifications as the shared brief for the resume, letter, and interview prep.", "Kept the master resume unchanged; created a separate application version.", "Preserved job headers and reverse-chronological history; prioritized relevant bullets within each role.", "Moved matching skills first and included employer-linked achievement notes.", "Standardized headings and single-column text without duplicating the master resume."],
    warnings: ["Local mode: evidence selection and formatting, not AI rewriting. Connect NVIDIA for deeper role-specific rewriting.", ...parsed.warnings, ...(profile.resume.includes("EXAMPLE RESUME") ? ["This uses the example profile. Replace it with your real experience before applying."] : [])],
  };
  return { tailoredResume, coverLetter, report };
}
// Compatibility helpers share the same non-fabricating application builder.
export function localCoverLetter(profile: Profile, job: RoleJob) { return localApplication(profile, job).coverLetter; }
export function localTailoredResume(profile: Profile, job: RoleJob) { return localApplication(profile, job).tailoredResume; }
export function documentFilename(name: string, company: string, role: string, kind: string, format: string) {
  const clean = (s: string, limit: number) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, limit);
  return [clean(name, 45) || "Candidate", clean(company, 35), clean(role, 65), kind === "resume" ? "Resume" : kind === "cover_letter" ? "Cover_Letter" : kind === "interview" ? "Interview_Prep" : clean(kind, 20) || "Document"].filter(Boolean).join("_") + "." + format;
}
