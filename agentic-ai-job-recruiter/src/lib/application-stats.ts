import type { Application, ApplicationStatus } from "./types";
const CLOSED: ApplicationStatus[] = ["rejected"];
const CONVERSATION: ApplicationStatus[] = ["interview", "offer"];
export function applicationStats(applications: Application[]) {
  const count = (statuses: ApplicationStatus[]) => applications.filter(application => statuses.includes(application.status)).length;
  return {
    total: applications.length, inReview: count(["draft", "review"]), ready: count(["approved"]),
    applied: count(["applied"]), interviews: count(["interview"]), conversations: count(CONVERSATION), offers: count(["offer"]),
    closed: count(CLOSED), active: applications.length - count(CLOSED),
    columnsTotal: count(["draft", "review", "approved", "applied", "interview", "offer"]),
  };
}
