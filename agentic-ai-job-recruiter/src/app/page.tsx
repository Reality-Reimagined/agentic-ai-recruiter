import ScoutApp from "@/components/scout-app";
import { getWorkspace } from "@/lib/store";
import type { Page } from "@/lib/types";
export const dynamic = "force-dynamic";
export default async function HomePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const params = await searchParams;
  const pages: Page[] = ["overview", "jobs", "applications", "agents", "documents", "profile", "activity", "settings", "resources"];
  const initialPage = pages.includes(params.view as Page) ? params.view as Page : "overview";
  const initialData = await getWorkspace();
  return <ScoutApp initialData={initialData} initialPage={initialPage}/>;
}
