import type { Job, Profile, Preferences } from "./types";
import { safeLink } from "./integrations";
import { extractSalary, formatPay, payPeriod } from "./compensation";
import { countryName, matchesSearchLocation, jobGeography } from "./geography";
export { extractSalary } from "./compensation";

type Board = Preferences["boards"][number];
interface GreenhouseJob {
  id: number; title: string; location?: { name: string }; content?: string; company_name?: string;
  pay_input_ranges?: { min_cents: number; max_cents: number; currency_type: string; title?: string }[];
  metadata?: { name?: string; value?: unknown }[];
}
interface LeverJob {
  id: string; text: string; categories?: { location?: string; commitment?: string; team?: string };
  descriptionPlain?: string; description?: string; lists?: { text: string; content: string }[];
  workplaceType?: string; salaryRange?: { min: number; max: number; currency: string; interval: string };
  additionalPlain?: string;
}
interface AshbyJob {
  id: string; title: string; departmentName?: string; department?: string; locationName?: string; location?: string; employmentType?: string;
  isRemote?: boolean; workplaceType?: string; jobUrl?: string; applyUrl?: string; descriptionHtml?: string;
  descriptionPlain?: string; compensationTierSummary?: string; isListed?: boolean;
  address?: { postalAddress?: { addressCountry?: string } };
  secondaryLocations?: { location?: string; address?: { addressCountry?: string } }[];
  compensation?: { summary?: string; scrapeableCompensationSalarySummary?: string; compensationTiers?: { components?: { minValue?: number; maxValue?: number; currencyCode?: string; interval?: string; compensationType?: string }[] }[] };
}
const NAMES: Record<string, string> = {
  airbnb: "Airbnb", figma: "Figma", stripe: "Stripe", netflix: "Netflix", notion: "Notion", gitlab: "GitLab",
  discord: "Discord", dropbox: "Dropbox", pinterest: "Pinterest", coinbase: "Coinbase", anthropic: "Anthropic",
  openai: "OpenAI", databricks: "Databricks", cloudflare: "Cloudflare", hubspot: "HubSpot", palantir: "Palantir",
  linear: "Linear", ramp: "Ramp", twilio: "Twilio", snowflake: "Snowflake", "1password": "1Password", cohere: "Cohere", hootsuite: "Hootsuite", canonical: "Canonical", zapier: "Zapier",
};
export function plainText(value: string) {
  let text = value;
  for (let i = 0; i < 2; i++) text = text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
  return text.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<\/(p|div|li|h[1-6])>/gi, "\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n/g, "\n\n").trim().slice(0, 18000);
}
async function publicFetch(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(22000), redirect: "error", headers: { "User-Agent": "ScoutRecruiter/1.0 (public job discovery)", Accept: "application/json, text/html" }, cache: "no-store" });
  if (!response.ok) throw new Error(`Source returned ${response.status}. The board or job may no longer be available.`);
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The source returned no content.");
  const decoder = new TextDecoder(); let result = ""; let size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength; if (size > 6_000_000) { await reader.cancel(); throw new Error("Source exceeded the safe import size."); }
    result += decoder.decode(value, { stream: true });
  }
  return result + decoder.decode();
}
function sourceCountry(code?: string) { const normalized = code === "USA" ? "US" : code === "CAN" ? "CA" : code === "GBR" ? "GB" : code; return normalized ? countryName(normalized) : ""; }
function companyName(slug: string) { return NAMES[slug] || slug.charAt(0).toUpperCase() + slug.slice(1); }
function applySalary(job: Job, posted?: string) {
  job.salary = posted || extractSalary(job.description) || "Not disclosed";
  return job;
}
function baseJob(id: string, title: string, company: string, location: string, description: string, source: string, url: string): Job {
  return { id, title, company, location: location || "Not specified", workplace: /remote/i.test(location) ? "Remote" : /hybrid/i.test(location) ? "Hybrid" : "On-site / unspecified", description, source, url, salary: "", employment: "Full-time", tags: [], score: 0, reason: "Not assessed yet.", saved: false, hidden: false, demo: false, createdAt: new Date().toISOString() };
}
function greenhouseJob(raw: GreenhouseJob, slug: string): Job {
  const job = baseJob(`greenhouse-${slug}-${raw.id}`, raw.title, raw.company_name || companyName(slug), raw.location?.name || "", plainText(raw.content || ""), "Greenhouse", `https://job-boards.greenhouse.io/${slug}/jobs/${raw.id}`);
  const pay = raw.pay_input_ranges?.[0];
  const metaPay = (raw.metadata || []).map(m => `${m.name || ""} ${typeof m.value === "string" ? m.value : ""}`).join(" ");
  return applySalary(job, pay ? formatPay(pay.min_cents / 100, pay.max_cents / 100, pay.currency_type, payPeriod(pay.title || "")) : extractSalary(metaPay));
}
function leverJob(raw: LeverJob, slug: string): Job {
  const description = plainText((raw.descriptionPlain || raw.description || "") + "\n" + (raw.additionalPlain || "") + "\n" + (raw.lists || []).map(l => l.text + "\n" + l.content).join("\n"));
  const job = baseJob(`lever-${slug}-${raw.id}`, raw.text, companyName(slug), raw.categories?.location || "", description, "Lever", `https://jobs.lever.co/${slug}/${raw.id}`);
  if (raw.workplaceType) job.workplace = raw.workplaceType.charAt(0).toUpperCase() + raw.workplaceType.slice(1);
  job.employment = raw.categories?.commitment || "Not specified";
  return applySalary(job, raw.salaryRange ? formatPay(raw.salaryRange.min, raw.salaryRange.max, raw.salaryRange.currency, payPeriod(raw.salaryRange.interval)) : "");
}
function ashbyJob(raw: AshbyJob, slug: string): Job {
  const places = [raw.locationName || (typeof raw.location === "string" ? raw.location : ""), sourceCountry(raw.address?.postalAddress?.addressCountry), ...(raw.secondaryLocations || []).flatMap(loc => [loc.location, sourceCountry(loc.address?.addressCountry)])].filter(Boolean);
  const place = [...new Set(places)].join("; ");
  const loc = raw.isRemote ? (place ? `Remote · ${place}` : "Remote") : place;
  const job = baseJob(`ashby-${slug}-${raw.id}`, raw.title, companyName(slug), loc, plainText(raw.descriptionPlain || raw.descriptionHtml || ""), "Ashby", safeLink(raw.jobUrl || raw.applyUrl || "") || `https://jobs.ashbyhq.com/${slug}/${raw.id}`);
  if (raw.workplaceType) job.workplace = raw.workplaceType;
  else if (raw.isRemote) job.workplace = "Remote";
  if (raw.employmentType) job.employment = raw.employmentType.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
  const tier = raw.compensation?.compensationTiers?.[0]?.components?.find(c => c.compensationType === "Salary" && c.minValue && c.maxValue);
  return applySalary(job, tier ? formatPay(tier.minValue!, tier.maxValue!, tier.currencyCode, payPeriod(tier.interval || "")) : extractSalary(raw.compensation?.summary || raw.compensation?.scrapeableCompensationSalarySummary || raw.compensationTierSummary || ""));
}
export function localMatch(job: Job, profile: Profile): Job {
  const roleTokens = [...new Set(profile.targetRoles.toLowerCase().split(/[\s,/]+/).filter(t => t.length > 2 && !["senior", "junior", "staff", "lead", "principal"].includes(t)))];
  const title = job.title.toLowerCase(); const text = `${title} ${job.description}`.toLowerCase();
  const titleFit = roleTokens.length ? roleTokens.filter(t => title.includes(t.replace(/er$/, ""))).length / roleTokens.length : 0;
  const skills = profile.skills.split(",").map(s => s.trim()).filter(Boolean);
  const hits = skills.filter(s => text.includes(s.toLowerCase()));
  const geo = jobGeography(job);
  const locationFit = matchesSearchLocation(job, profile) && (!!profile.residenceCountry && geo.countries.includes(profile.residenceCountry) || geo.worldwide || (!!profile.location && job.location.toLowerCase().includes(profile.location.split(",")[0].toLowerCase())));
  job.score = Math.min(95, Math.round(25 + titleFit * 45 + (skills.length ? hits.length / skills.length * 20 : 0) + (locationFit ? 10 : 0)));
  job.tags = hits.slice(0, 4);
  if (!job.salary) applySalary(job);
  job.reason = `Local keyword estimate, not an AI assessment. ${Math.round(titleFit * 100)}% target-role keyword overlap. ${hits.length ? `Skills found: ${hits.join(", ")}.` : "No exact skill keywords found."} ${locationFit ? "Location or remote preference appears aligned." : "Confirm location and working arrangements."} ${job.salary === "Not disclosed" ? "No verifiable pay range was found; confirm compensation with the employer." : "Compensation is source-provided; verify currency, period, location tier, and base versus total pay."}`;
  return job;
}
export async function fetchBoard(board: Board, profile: Profile, remoteOnly: boolean) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(board.slug)) throw new Error("Invalid board identifier.");
  let found: Job[];
  if (board.provider === "greenhouse") {
    const data = JSON.parse(await publicFetch(`https://boards-api.greenhouse.io/v1/boards/${board.slug}/jobs?content=true&pay_transparency=true`));
    if (!Array.isArray(data.jobs)) throw new Error("The board returned an unexpected format.");
    found = data.jobs.slice(0, 2000).filter((j: GreenhouseJob) => j.title && j.id).map((j: GreenhouseJob) => greenhouseJob(j, board.slug));
  } else if (board.provider === "lever") {
    const data = JSON.parse(await publicFetch(`https://api.lever.co/v0/postings/${board.slug}?mode=json`));
    if (!Array.isArray(data)) throw new Error("The board returned an unexpected format.");
    found = data.slice(0, 2000).filter((j: LeverJob) => j.text && j.id).map((j: LeverJob) => leverJob(j, board.slug));
  } else {
    const data = JSON.parse(await publicFetch(`https://api.ashbyhq.com/posting-api/job-board/${board.slug}?includeCompensation=true`));
    const list = Array.isArray(data?.jobs) ? data.jobs : Array.isArray(data) ? data : null;
    if (!list) throw new Error("The board returned an unexpected format.");
    found = list.slice(0, 2000).filter((j: AshbyJob) => j.title && j.id && j.isListed !== false).map((j: AshbyJob) => ashbyJob(j, board.slug));
  }
  return found.map(j => localMatch(j, profile)).filter(j => j.score >= 50 && matchesSearchLocation(j, profile) && (!remoteOnly || /remote/i.test(j.workplace))).sort((a, b) => b.score - a.score).slice(0, 25);
}
const PAGE_HOSTS = new Set(["jobs.ashbyhq.com", "careers.airbnb.com", "www.lifeatspotify.com", "www.figma.com", "linear.app", "vercel.com", "stripe.com", "ramp.com"]);
function findPosting(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) { for (const item of value) { const found = findPosting(item); if (found) return found; } return null; }
  const obj = value as Record<string, unknown>;
  if (obj["@type"] === "JobPosting" || (Array.isArray(obj["@type"]) && obj["@type"].includes("JobPosting"))) return obj;
  return obj["@graph"] ? findPosting(obj["@graph"]) : null;
}
function postingSalary(posting: Record<string, unknown>) {
  const base = posting.baseSalary as { value?: { minValue?: number; maxValue?: number; value?: number; unitText?: string }; currency?: string } | undefined;
  const value = base?.value;
  if (value?.minValue && value?.maxValue) return formatPay(Number(value.minValue), Number(value.maxValue), base?.currency, payPeriod(value.unitText || ""));
  if (typeof value?.value === "number") return formatPay(value.value, value.value, base?.currency, payPeriod(value.unitText || ""));
  return extractSalary(String(posting.description || ""));
}
export async function importJob(value: string, profile: Profile) {
  const clean = safeLink(value); if (!clean) throw new Error("Enter a valid HTTPS job URL.");
  const url = new URL(clean); if (url.port && url.port !== "443") throw new Error("Only standard HTTPS URLs are supported.");
  const parts = url.pathname.split("/").filter(Boolean);
  let job: Job;
  if (["boards.greenhouse.io", "job-boards.greenhouse.io"].includes(url.hostname) && /^[\w-]+$/.test(parts[0] || "") && parts[1] === "jobs" && /^\d+$/.test(parts[2] || "")) {
    const data = JSON.parse(await publicFetch(`https://boards-api.greenhouse.io/v1/boards/${parts[0]}/jobs/${parts[2]}?pay_transparency=true`));
    job = greenhouseJob(data, parts[0]);
  } else if (url.hostname === "jobs.lever.co" && /^[\w-]+$/.test(parts[0] || "") && /^[\w-]+$/.test(parts[1] || "")) {
    const data = JSON.parse(await publicFetch(`https://api.lever.co/v0/postings/${parts[0]}/${parts[1]}?mode=json`));
    job = leverJob(data, parts[0]);
  } else if (url.hostname === "jobs.ashbyhq.com" && /^[\w-]+$/.test(parts[0] || "")) {
    const data = JSON.parse(await publicFetch(`https://api.ashbyhq.com/posting-api/job-board/${parts[0]}?includeCompensation=true`));
    const list: AshbyJob[] = Array.isArray(data?.jobs) ? data.jobs : [];
    const match = list.find(j => j.id === parts[1] || (j.jobUrl && safeLink(j.jobUrl) === clean) || (j.applyUrl && safeLink(j.applyUrl) === clean));
    if (!match) throw new Error("That Ashby job could not be found on the public board.");
    job = ashbyJob(match, parts[0]);
  } else if (PAGE_HOSTS.has(url.hostname)) {
    const robots = await fetch(`${url.origin}/robots.txt`, { redirect: "error", signal: AbortSignal.timeout(8000) });
    if (robots.ok) {
      const rules = (await robots.text()).split("\n").map(l => l.match(/^Disallow:\s*(\S+)/i)?.[1]).filter(Boolean) as string[];
      if (rules.some(rule => rule === "/" || url.pathname.startsWith(rule.split("*")[0]))) throw new Error("This page’s robots.txt disallows automated reading. Add an ATS job link instead.");
    } else if (robots.status !== 404) throw new Error("Could not verify this site's crawling policy. Use its ATS link instead.");
    const html = await publicFetch(clean);
    let posting: Record<string, unknown> | null = null;
    for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try { posting = findPosting(JSON.parse(match[1])); } catch { /* Continue to the next structured-data block. */ }
      if (posting) break;
    }
    if (!posting || typeof posting.title !== "string") throw new Error("No public JobPosting data was found. JavaScript-only pages may need Browser Use; try a direct Greenhouse, Lever, or Ashby job URL.");
    const org = posting.hiringOrganization as { name?: string } | undefined;
    const loc = posting.jobLocation as { address?: { addressLocality?: string; addressCountry?: string } } | undefined;
    job = applySalary(baseJob(`web-${Buffer.from(clean).toString("base64url").slice(0, 180)}`, posting.title, org?.name || url.hostname, [loc?.address?.addressLocality, sourceCountry(loc?.address?.addressCountry)].filter(Boolean).join(", ") || (posting.jobLocationType === "TELECOMMUTE" ? "Remote" : "Not specified"), plainText(String(posting.description || "")), "Public page", clean), postingSalary(posting));
  } else throw new Error("Supported sources: Greenhouse, Lever, Ashby, and public job pages on Airbnb, Spotify, Figma, Linear, Vercel, Stripe, or Ramp. Use a direct job URL, not a search page.");
  return localMatch(job, profile);
}
