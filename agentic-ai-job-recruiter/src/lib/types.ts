export type Page = "overview" | "jobs" | "applications" | "agents" | "documents" | "profile" | "activity" | "settings" | "resources";
export type AgentName = "orchestrator" | "discovery" | "matching" | "application" | "outreach";
export interface Profile {
  name: string; email: string; phone: string; headline: string; location: string;
  targetRoles: string; skills: string; resume: string; portfolio: string; linkedin: string;
  salaryMin: number; salaryMax: number; workStyle: string; experience: string;
  achievements?: string; residenceCountry?: string; citizenship?: "unspecified" | "CA" | "MX" | "US" | "other";
  targetCountries?: string[]; targetLocations?: string; excludeUS?: boolean; considerTN?: boolean;
  includeUnknownLocations?: boolean; salaryCurrency?: string; tnProfession?: string;
}
export interface ResumeEvidence {
  role: string; requirement: string; text: string; sourceQuote: string; source: "master" | "achievements"; connection: string;
}
export interface JobRequirement {
  id: string; text: string; kind: "responsibility" | "qualification"; focus: string;
}
export interface JobBrief {
  jobId: string | null; title: string; company: string; location: string; sourceUrl: string;
  fingerprint: string; requirements: JobRequirement[]; quality: "detailed" | "limited" | "missing"; notes: string[];
}
export interface InterviewQuestion {
  id: string; requirementId: string; category: string; question: string;
  followUps: string[]; answerFocus: string[];
  evidence: { role: string; quote: string; source: "master" | "achievements" } | null;
}
export interface InterviewGuide {
  generatedAt: string; questions: InterviewQuestion[];
  questionsToAsk: { requirementId: string; question: string }[];
  warnings: string[]; sourceProfileHash: string; contentHash: string;
}
export interface DocumentContext {
  jobBrief: JobBrief; mode: "local" | "nemotron" | "mixed"; interview?: InterviewGuide;
}
export interface TailoringReport {
  mode: "nemotron" | "local" | "mixed"; generatedAt: string; sourceResume: string; sourceAchievements: string;
  resumeHash: string; letterHash: string; matchedKeywords: string[]; gaps: string[]; questions: string[];
  evidence: ResumeEvidence[]; changes: string[]; warnings: string[]; jobBrief?: JobBrief;
}
export interface BrowserStep {
  number: number; url: string; actions: string[]; nextGoal: string;
  evaluationPreviousGoal: string; memory: string; screenshotUrl: string; duration: number;
}
export interface BrowserTrace {
  taskId: string; sessionId: string; liveUrl: string | null; submitMode: boolean; status: string;
  output: string; isSuccess: boolean | null; cost: string | null; startedAt: string | null;
  finishedAt: string | null; steps: BrowserStep[]; fetchedAt: string;
}
export interface Preferences {
  boards: { provider: "greenhouse" | "lever" | "ashby"; slug: string }[];
  autoDraft: boolean; autoMarkApplied: boolean; minMatch: number; remoteOnly: boolean;
  enabledAgents: { discovery: boolean; matching: boolean; application: boolean; outreach: boolean };
}
export interface Job {
  id: string; title: string; company: string; location: string; workplace: string;
  employment: string; salary: string; tags: string[]; score: number; reason: string;
  source: string; url: string; description: string; saved: boolean; hidden: boolean;
  demo: boolean; createdAt: string;
}
export type ApplicationStatus = "draft" | "review" | "approved" | "applied" | "interview" | "offer" | "rejected";
export interface Application {
  id: string; jobId: string; status: ApplicationStatus; coverLetter: string; tailoredResume: string; notes: string;
  tailoring: TailoringReport | null;
  followUpDate: string; browserTaskId: string | null; browserStatus: string | null;
  browserSessionId: string | null; browserLiveUrl: string | null; browserSubmit: boolean;
  browserTrace: BrowserTrace | null;
  createdAt: string; updatedAt: string;
}
export interface Activity {
  id: string; agent: AgentName; title: string; detail: string; status: string;
  demo: boolean; runId: string | null; createdAt: string;
}
export interface AgentRun {
  id: string; kind: string; status: string; summary: string; mode: string;
  createdAt: string; updatedAt: string;
}
export interface Document {
  id: string; name: string; kind: string; content: string; demo: boolean; createdAt: string;
  jobId?: string | null; context?: DocumentContext | null;
}
export interface Workspace {
  profile: Profile; preferences: Preferences; jobs: Job[]; applications: Application[];
  activities: Activity[]; runs: AgentRun[]; documents: Document[];
  connections: { nvidia: boolean; browser: boolean; nvidiaSource: string; browserSource: string; browserCreditsUsd?: number | null; browserMonthlyCreditsUsd?: number | null; browserActiveSessions?: number | null; browserSessionLimit?: number | null; browserPlan?: string | null };
}
