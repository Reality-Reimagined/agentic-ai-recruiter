import type { Job, Profile } from "./types";

export const COUNTRIES = [
  { code: "CA", name: "Canada" }, { code: "US", name: "United States" }, { code: "GB", name: "United Kingdom" },
  { code: "IE", name: "Ireland" }, { code: "DE", name: "Germany" }, { code: "FR", name: "France" },
  { code: "NL", name: "Netherlands" }, { code: "ES", name: "Spain" }, { code: "AU", name: "Australia" },
  { code: "NZ", name: "New Zealand" }, { code: "MX", name: "Mexico" }, { code: "IN", name: "India" },
  { code: "SG", name: "Singapore" }, { code: "JP", name: "Japan" }, { code: "OTHER", name: "Other countries" },
];
export const TN_SOURCE = "https://www.uscis.gov/working-in-the-united-states/temporary-workers/tn-usmca-professionals";
export const TN_LIST_SOURCE = "https://www.ecfr.gov/current/title-8/chapter-I/subchapter-B/part-214/section-214.6";
export const TN_PROFESSIONS = ["Accountant", "Architect", "Computer Systems Analyst", "Engineer", "Graphic Designer", "Industrial Designer", "Management Consultant", "Scientific Technician / Technologist", "Technical Publications Writer", "Registered Nurse", "Other listed profession"];

export function normalizeProfile(profile: Profile): Profile {
  return { achievements: "", residenceCountry: "", citizenship: "unspecified", targetCountries: [], targetLocations: "", excludeUS: false, considerTN: false, includeUnknownLocations: true, salaryCurrency: "USD", tnProfession: "", ...profile };
}
export function countryName(code: string) { return COUNTRIES.find(c => c.code === code)?.name || code; }
type Place = Pick<Job, "title" | "location" | "description" | "workplace">;
const PATTERNS: [string, RegExp][] = [
  ["CA", /\b(canada|canadian|toronto|vancouver|montreal|montréal|ottawa|calgary|edmonton|winnipeg|waterloo|kitchener|quebec|québec|ontario|british columbia|nova scotia|halifax|saskatoon|victoria,?\s*bc)\b/i],
  ["US", /\b(united states|usa|u\.s\.?|us only|remote[ -]+us|us[ -]+remote|san francisco|new york|nyc|boston|austin|seattle|chicago|los angeles|san diego|atlanta|washington|denver|miami|california|texas|massachusetts)\b|,\s*(CA|NY|TX|WA|MA|FL|CO|IL|GA|PA|VA|OH|NC)\b/i],
  ["GB", /\b(united kingdom|uk|u\.k\.?|london|england|scotland|wales|manchester|bristol|edinburgh)\b/i],
  ["IE", /\b(ireland|dublin|cork)\b/i], ["DE", /\b(germany|berlin|munich|münchen|hamburg|frankfurt)\b/i],
  ["FR", /\b(france|paris|lyon)\b/i], ["NL", /\b(netherlands|amsterdam|rotterdam|utrecht)\b/i],
  ["ES", /\b(spain|madrid|barcelona)\b/i], ["AU", /\b(australia|sydney|melbourne|brisbane|perth)\b/i],
  ["NZ", /\b(new zealand|auckland|wellington)\b/i], ["MX", /\b(mexico|méxico|mexico city|guadalajara)\b/i],
  ["IN", /\b(india|bengaluru|bangalore|mumbai|delhi|hyderabad|pune)\b/i], ["SG", /\bsingapore\b/i], ["JP", /\b(japan|tokyo|osaka)\b/i],
  ["OTHER", /\b(brazil|brasil|sweden|switzerland|norway|finland|denmark|poland|portugal|italy|belgium|austria|israel|argentina|south africa|philippines|indonesia)\b/i],
];
export function jobGeography(job: Place) {
  const location = job.location || "";
  const codes = new Set(PATTERNS.filter(([, re]) => re.test(location)).map(([code]) => code));
  if (/^CA$/i.test(location.trim())) codes.add("CA");
  if (/^US$/i.test(location.trim())) codes.add("US");
  if (/\blondon\b/i.test(location) && /\b(ontario|canada|ON)\b/i.test(location)) codes.delete("GB");
  if (/\bvancouver,?\s*(?:WA|Washington)\b/i.test(location)) codes.delete("CA");
  if (/\bnorth america\b/i.test(location)) { codes.add("CA"); codes.add("US"); codes.add("MX"); }
  const explicitRules = (job.description || "").split(/[\n.!?]+/).filter(line => /(?:must (?:be|reside|live)|(?:role|position|applicants|candidates|remote|hiring).{0,45}(?:based in|located in|open to|eligible in|within)|work from (?:anywhere|canada|the united))/i.test(line) && !/offices? (?:in|across)/i.test(line)).join(". ");
  const usOnly = /(?:\b(?:US|USA|U\.S\.?|United States)[ -]+only\b|(?:must|only).{0,45}(?:reside|based|located|live).{0,20}(?:United States|U\.S\.?\b)|remote.{0,12}(?:United States|USA|US)[ -]*only)/i.test(location + ". " + explicitRules);
  if (usOnly) { codes.clear(); codes.add("US"); }
  else if (!codes.size) for (const [code, re] of PATTERNS) if (re.test(explicitRules)) codes.add(code);
  const remote = /remote/i.test(job.workplace) || /remote/i.test(location);
  const worldwide = remote && !usOnly && codes.size === 0 && /worldwide|anywhere in the world|work from anywhere|global remote/i.test(location + " " + explicitRules);
  return { countries: [...codes], remote, worldwide, usOnly, unknown: codes.size === 0 && !worldwide };
}
const TN_RULES: { profession: string; title: RegExp; duties: RegExp }[] = [
  { profession: "Accountant", title: /accountant|accounting/i, duties: /financial statements|audit|accounting|tax compliance/i },
  { profession: "Architect", title: /architect/i, duties: /buildings|architectural design|construction|licens/i },
  { profession: "Computer Systems Analyst", title: /systems analyst|business systems analyst/i, duties: /systems analysis|requirements|information systems|system design/i },
  { profession: "Engineer", title: /engineer/i, duties: /engineering|software design|systems design|engineering degree|bachelor.*(?:computer|engineering)/i },
  { profession: "Graphic Designer", title: /graphic designer|visual designer|brand designer/i, duties: /visual|graphic|typography|brand|communication design/i },
  { profession: "Industrial Designer", title: /industrial designer/i, duties: /physical product|manufactur|industrial design|materials/i },
  { profession: "Technical Publications Writer", title: /technical writer|technical publications/i, duties: /documentation|technical writing|manuals/i },
  { profession: "Registered Nurse", title: /registered nurse|\brn\b/i, duties: /licens|registered nurs|patient/i },
  { profession: "Management Consultant", title: /management consultant/i, duties: /advisory|consulting|organizational analysis|recommendations/i },
];
export function tnAssessment(job: Place, profile: Profile) {
  const citizen = profile.citizenship === "CA" || profile.citizenship === "MX";
  const geo = jobGeography(job);
  const text = `${job.title}\n${job.description}`;
  const explicit = /\bTN\s*(?:visa|status|classification)|USMCA|NAFTA/i.test(text);
  const blocked = /(?:US|U\.S\.|United States) citizens? only|must (?:be|have).{0,15}(?:US|U\.S\.|United States) citizenship|no (?:TN|visa|immigration) (?:support|sponsorship)|(?:do not|does not|don't|cannot|will not|unable to).{0,25}(?:sponsor|sponsorship|TN)/i.test(text);
  const match = TN_RULES.find(rule => rule.title.test(job.title) && rule.duties.test(job.description) && (!profile.tnProfession || profile.tnProfession === rule.profession || profile.tnProfession === "Other listed profession"));
  const possible = citizen && geo.countries.includes("US") && !blocked && (explicit || !!match);
  return { possible, explicit, blocked, citizen, profession: match?.profession || (explicit ? profile.tnProfession || "Requires profession review" : ""),
    label: blocked ? "Employer restriction — clarify first" : possible ? explicit ? "TN mentioned · verify eligibility" : "Possible TN profession · review required" : "TN fit not established",
    detail: !citizen ? "TN is for Canadian or Mexican citizens, not Canadian residence or permanent residency alone. Citizenship is never inferred from your address." : blocked ? "The posting contains an authorization or sponsorship restriction. Do not assume TN is accepted; ask the employer." : possible ? "A title/duties signal is not an eligibility decision. Confirm the actual duties, listed profession, degree/licence, prearranged U.S. job, and employer support with a qualified immigration professional." : "No clear listed-profession signal was found. Product management, general sales, and general business roles are not automatically TN professions.",
    checks: ["Match actual job duties to an official USMCA profession—not just the title.", "Verify the profession’s specific degree, experience alternatives, and licensing requirements.", "Obtain the employer’s job offer and detailed support documentation.", "Canadian citizens generally seek TN admission rather than a consular TN visa; CBP/USCIS makes the decision.", "Working remotely while physically in Canada is a separate employment/payroll question, not U.S. TN admission."],
  };
}
export function matchesSearchLocation(job: Place, input: Profile): boolean {
  const p = normalizeProfile(input); const geo = jobGeography(job);
  const target = p.targetCountries || [];
  const nonUS = geo.countries.filter(c => c !== "US");
  const tnException = !!p.considerTN && tnAssessment(job, p).possible;
  if (p.excludeUS && geo.countries.includes("US") && !nonUS.length && !tnException) return false;
  let countryFit = !target.length || geo.worldwide || geo.countries.some(c => target.includes(c) && !(p.excludeUS && c === "US"));
  if (geo.unknown && (target.length || p.excludeUS || p.targetLocations?.trim())) countryFit = !!p.includeUnknownLocations;
  if (tnException) countryFit = true;
  if (!countryFit) return false;
  const cities = (p.targetLocations || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  if (cities.length && !geo.remote && !job.location.toLowerCase().includes("not specified") && !cities.some(city => job.location.toLowerCase().includes(city)) && !tnException) return false;
  return true;
}
export function searchLocationLabel(profile: Profile) {
  const target = profile.targetCountries || [];
  let label = target.length ? target.map(countryName).join(", ") : "All countries";
  if (profile.excludeUS) label += " · excluding U.S.-only";
  if (profile.considerTN) label += " · possible TN roles for review";
  return label;
}
