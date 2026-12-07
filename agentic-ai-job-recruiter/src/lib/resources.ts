import type { Preferences } from "./types";
export interface CompanySource { name: string; provider: Preferences["boards"][number]["provider"]; slug: string; region: string; note: string }
export const INTERNATIONAL_SOURCES: CompanySource[] = [
  { name: "1Password", provider: "ashby", slug: "1password", region: "Canada", note: "Security, product, engineering, and commercial roles." },
  { name: "Cohere", provider: "ashby", slug: "cohere", region: "Canada", note: "AI and business roles with Canadian and global locations." },
  { name: "Hootsuite", provider: "greenhouse", slug: "hootsuite", region: "Canada", note: "Social media software with Canadian opportunities." },
  { name: "GitLab", provider: "greenhouse", slug: "gitlab", region: "Global", note: "Distributed teams; each posting specifies eligible countries." },
  { name: "Canonical", provider: "greenhouse", slug: "canonical", region: "Global", note: "Open-source software roles across multiple regions." },
  { name: "Zapier", provider: "ashby", slug: "zapier", region: "Global", note: "Remote opportunities with role-specific country restrictions." },
  { name: "Linear", provider: "ashby", slug: "linear", region: "Global", note: "Product and engineering roles in North America and Europe." },
];
export const EMPLOYMENT_RESOURCES = [
  { name: "Canada Job Bank", category: "Canada", url: "https://www.jobbank.gc.ca/jobsearch/jobsearch", detail: "Government of Canada job listings, wage information, and labour-market tools.", tag: "Government" },
  { name: "Government of Canada Jobs", category: "Canada", url: "https://www.canada.ca/en/services/jobs/opportunities/government.html", detail: "Federal public-service opportunities and application guidance.", tag: "Government" },
  { name: "WorkBC", category: "Canada", url: "https://www.workbc.ca/search-and-prepare-job/find-jobs", detail: "British Columbia opportunities, career support, and employment services.", tag: "Local support" },
  { name: "Eluta", category: "Canada", url: "https://www.eluta.ca/", detail: "Canadian vacancies from employers’ own career websites.", tag: "Job search" },
  { name: "Indeed Canada", category: "Canada", url: "https://ca.indeed.com/", detail: "Search by Canadian city, job title, salary, and work style.", tag: "Job search" },
  { name: "LinkedIn Jobs", category: "Global", url: "https://www.linkedin.com/jobs/", detail: "International opportunities and professional networking. Use country filters.", tag: "Networking" },
  { name: "Wellfound", category: "Global", url: "https://wellfound.com/jobs", detail: "Startup opportunities with location, salary, and equity details where supplied.", tag: "Startups" },
  { name: "We Work Remotely", category: "Remote", url: "https://weworkremotely.com/", detail: "Remote roles; check each posting’s country and timezone restrictions.", tag: "Remote" },
  { name: "Remote OK", category: "Remote", url: "https://remoteok.com/", detail: "Remote job listings with region and location filters.", tag: "Remote" },
  { name: "EURES", category: "Global", url: "https://eures.europa.eu/index_en", detail: "European employment opportunities and cross-border living/working guidance.", tag: "Government" },
  { name: "Find a Job · UK", category: "Global", url: "https://findajob.dwp.gov.uk/", detail: "The UK government job-search service. Work authorization is separate.", tag: "Government" },
  { name: "Workforce Australia", category: "Global", url: "https://www.workforceaustralia.gov.au/", detail: "Australian job listings and employment services.", tag: "Government" },
  { name: "USCIS · TN Professionals", category: "TN / USMCA", url: "https://www.uscis.gov/working-in-the-united-states/temporary-workers/tn-usmca-professionals", detail: "Official citizenship, profession, credentials, and employer requirements.", tag: "Official guidance" },
  { name: "USMCA profession list · eCFR", category: "TN / USMCA", url: "https://www.ecfr.gov/current/title-8/chapter-I/subchapter-B/part-214/section-214.6", detail: "The listed professions and profession-specific requirements in 8 CFR 214.6.", tag: "Official regulation" },
];
