import { test, expect } from "@playwright/test";
import type { Workspace } from "@/lib/types";
test.use({ baseURL: "http://localhost:3000", viewport: { width: 1440, height: 1000 } });
test.setTimeout(90000);
test("Canada preferences, achievement bank and resource feeds persist without touching the master", async ({ page, request }) => {
  page.setDefaultTimeout(12000);
  const baseline = await (await request.get("/api/workspace")).json() as Workspace;
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  try {
    await page.goto("/?view=profile");
    await page.getByRole("combobox", { name: "Country you live in", exact: true }).selectOption("CA");
    await page.getByRole("combobox", { name: "Citizenship for TN review", exact: true }).selectOption("CA");
    await page.getByRole("button", { name: "Canada first", exact: true }).click();
    await page.getByRole("textbox", { name: "Preferred cities or regions" }).fill("Toronto, Vancouver");
    await page.getByRole("checkbox", { name: /Also include possible U.S. TN/ }).check();
    await page.getByRole("combobox", { name: "TN profession to explore", exact: true }).selectOption("Engineer");
    await page.getByRole("textbox", { name: "Achievement bank", exact: true }).fill("Example employer / role | Documented test achievement only | No external action is taken.");
    await page.getByRole("button", { name: "Save profile", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Your story is saved");
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Country you live in", exact: true })).toHaveValue("CA");
    await expect(page.getByRole("combobox", { name: "Citizenship for TN review", exact: true })).toHaveValue("CA");
    await expect(page.getByRole("textbox", { name: "Preferred cities or regions" })).toHaveValue("Toronto, Vancouver");
    await expect(page.getByRole("combobox", { name: "Salary preference currency", exact: true })).toHaveValue("CAD");
    const saved = await (await request.get("/api/workspace")).json() as Workspace;
    expect(saved.profile.targetCountries).toEqual(["CA"]); expect(saved.profile.excludeUS).toBe(true); expect(saved.profile.considerTN).toBe(true); expect(saved.profile.resume).toBe(baseline.profile.resume);
    await page.screenshot({ path: "artifacts/scout-canada-profile.png", fullPage: true, animations: "disabled" });
    await page.locator(".nav-item").filter({ hasText: "Employment resources" }).click();
    await expect(page.getByRole("heading", { name: "Your next chapter has no single address." })).toBeVisible();
    await expect(page.getByRole("link", { name: /Canada Job Bank/ })).toHaveAttribute("href", "https://www.jobbank.gc.ca/jobsearch/jobsearch");
    const source = page.locator(".source-resource-card").filter({ hasText: "1Password" });
    const add = source.getByRole("button", { name: "Add source", exact: true });
    if (await add.isVisible()) { await add.click(); await expect(source.getByRole("button", { name: "Added", exact: true })).toBeDisabled(); }
    const withSource = await (await request.get("/api/workspace")).json() as Workspace;
    expect(withSource.preferences.boards.some(b => b.provider === "ashby" && b.slug === "1password")).toBe(true);
    await page.screenshot({ path: "artifacts/scout-resources-desktop.png", fullPage: true, animations: "disabled" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "artifacts/scout-resources-mobile.png", fullPage: true, animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("textbox", { name: "Search employment resources" }).fill("USCIS");
    await expect(page.locator(".employment-resource-card")).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally {
    // Use an independent request even if the browser context has closed.
    await fetch("http://localhost:3000/api/workspace", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "profile", profile: baseline.profile }) });
    await fetch("http://localhost:3000/api/workspace", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "preferences", preferences: baseline.preferences }) });
  }
});
