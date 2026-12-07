import type { Profile, Preferences, Job } from "./types";
import { INTERNATIONAL_SOURCES } from "./resources";
export const defaultProfile: Profile = {
  name: "Alex Morgan", email: "", phone: "", headline: "Product Designer", location: "San Francisco, CA",
  targetRoles: "Senior Product Designer, Product Designer", skills: "Product design, Figma, Design systems, Prototyping, UX research",
  resume: "Alex Morgan\nProduct Designer · San Francisco, CA\n\nEXAMPLE RESUME — replace with your own experience before using agents.\n\nPROFILE\nProduct designer with 5 years of experience making complex software feel simple. Interested in thoughtful products, collaborative teams, and accessible design.\n\nEXPERIENCE\nProduct Designer · Example Studio · 2021–present\nDesigned end-to-end web experiences in partnership with product and engineering teams. Contributed to a shared design system and facilitated user research.\n\nSKILLS\nProduct design, Figma, design systems, prototyping, UX research.",
  portfolio: "", linkedin: "", salaryMin: 140000, salaryMax: 200000, workStyle: "Remote or hybrid", experience: "5 years",
};
export const defaultPreferences: Preferences = {
  boards: [
    { provider: "greenhouse", slug: "figma" }, { provider: "greenhouse", slug: "stripe" }, { provider: "greenhouse", slug: "airbnb" },
    { provider: "greenhouse", slug: "notion" }, { provider: "greenhouse", slug: "discord" }, { provider: "greenhouse", slug: "dropbox" },
    { provider: "greenhouse", slug: "pinterest" }, { provider: "greenhouse", slug: "coinbase" }, { provider: "greenhouse", slug: "gitlab" },
    { provider: "greenhouse", slug: "anthropic" }, { provider: "greenhouse", slug: "openai" }, { provider: "greenhouse", slug: "databricks" },
    { provider: "greenhouse", slug: "cloudflare" }, { provider: "greenhouse", slug: "hubspot" },
    { provider: "lever", slug: "netflix" }, { provider: "lever", slug: "palantir" },
    { provider: "ashby", slug: "linear" }, { provider: "ashby", slug: "ramp" },
  ],
  autoDraft: false, autoMarkApplied: false, minMatch: 70, remoteOnly: false,
  enabledAgents: { discovery: true, matching: true, application: true, outreach: true },
};
defaultPreferences.boards = [...new Map([...defaultPreferences.boards, ...INTERNATIONAL_SOURCES.map(({ provider, slug }) => ({ provider, slug }))].map(b => [`${b.provider}:${b.slug}`, b])).values()];
const rows = [
  ["linear", "Senior Product Designer", "Linear", "San Francisco, CA", "Remote", "$160k – $200k", 98, ["Product design", "Design systems", "B2B SaaS"]],
  ["notion", "Product Designer, Core", "Notion", "San Francisco, CA", "Hybrid", "$150k – $190k", 96, ["Product design", "Collaboration", "Figma"]],
  ["figma", "Senior Product Designer", "Figma", "San Francisco, CA", "Remote", "$165k – $210k", 94, ["Design tools", "Prototyping", "UX research"]],
  ["stripe", "Product Designer, Payments", "Stripe", "New York, NY", "Remote", "$155k – $205k", 92, ["Fintech", "Product design", "Design systems"]],
  ["vercel", "Product Designer", "Vercel", "San Francisco, CA", "Remote", "$145k – $185k", 91, ["Developer tools", "Figma", "Design systems"]],
  ["airbnb", "Senior Experience Designer", "Airbnb", "San Francisco, CA", "Hybrid", "$170k – $220k", 89, ["UX research", "Product design", "Travel"]],
  ["ramp", "Product Designer, Growth", "Ramp", "New York, NY", "Hybrid", "$140k – $180k", 87, ["Growth", "Fintech", "Prototyping"]],
  ["spotify", "Product Designer, Listening", "Spotify", "New York, NY", "Hybrid", "$140k – $175k", 85, ["Consumer", "Music", "UX research"]],
] as const;
const urls: Record<string, string> = {
  linear: "https://linear.app/careers", notion: "https://www.notion.so/careers", figma: "https://www.figma.com/careers/",
  stripe: "https://stripe.com/jobs", vercel: "https://vercel.com/careers", airbnb: "https://careers.airbnb.com/",
  ramp: "https://ramp.com/careers", spotify: "https://www.lifeatspotify.com/jobs",
};
export const sampleJobs: Job[] = rows.map(([id, title, company, location, workplace, salary, score, tags], i) => ({
  id: `demo-${id}`, title, company, location, workplace, salary, score, tags: [...tags], employment: "Full-time",
  reason: "Example match: this role aligns with the sample profile’s product design, Figma, and design systems experience. Connect your profile and run a live search for a real assessment.",
  source: "Example", url: urls[id], description: `This is an illustrative ${title} opportunity at ${company}, not a verified live vacancy.\n\nAbout the role\nHelp create intuitive, beautifully crafted product experiences. Collaborate with product managers, researchers, and engineers to turn complex challenges into simple, considered solutions.\n\nWhat you’ll do\n• Own the design process from discovery to delivery\n• Develop prototypes and validate ideas with users\n• Contribute to an accessible, cohesive design system\n• Partner closely with engineering and product teams\n\nWhat you’ll bring\n• A portfolio of thoughtful product design work\n• Experience with Figma and interactive prototyping\n• A collaborative, curious approach to solving problems\n\nOpen the company careers page to find current vacancies, or run a live search in Scout.`,
  saved: id === "linear" || id === "figma", hidden: false, demo: true,
  createdAt: new Date(Date.now() - i * 3600000).toISOString(),
}));
