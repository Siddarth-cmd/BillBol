import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { State } from "../lib/store";

async function snapshot(page: Page, name: string) {
  if (process.env.BILLBOL_SCREENSHOTS !== "1") return;
  await mkdir("submission/screenshots", { recursive: true });
  await page.screenshot({ path: `submission/screenshots/${name}.png`, animations: "disabled" });
}

function action(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).or(page.getByRole("link", { name, exact: true }));
}

async function start(page: Page, scenario: string) {
  await page.goto("/demo");
  await action(page, scenario).click();
  await page.waitForURL(/\/jobs\/[^/]+$/);
}

async function phrase(page: Page) {
  await action(page, "Play next phrase").click();
}

async function storedJob(page: Page) {
  const id = new URL(page.url()).pathname.split("/")[2];
  return page.evaluate(id => {
    const state: State = JSON.parse(localStorage.getItem("billbol.demo.garage.v1") || "{}");
    const job = state.jobs?.find(candidate => candidate.id === id);
    if (!job) throw Error("The job opened by the evaluator was not persisted.");
    return job;
  }, id);
}

test("the landing page and demo entry fit mobile, tablet and desktop", async ({ page }) => {
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 400 ? 800 : 960 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Your voice\.\s*Your garage\./i);
    await expect(page.getByRole("link", { name: "Access your garage" }).first()).toBeVisible();
    const overflow=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:window.innerWidth,wide:[...document.querySelectorAll('.launch *')].filter(e=>e.getBoundingClientRect().right>window.innerWidth+2).slice(0,5).map(e=>e.className)}));
    expect(overflow.scroll,JSON.stringify(overflow)).toBeLessThanOrEqual(overflow.viewport);
    const preview = page.getByText("Voice-to-invoice example", {exact:true});
    await expect(preview).toBeVisible();
    for(let stage=0;stage<5;stage++) await page.getByRole("button",{name:"Next example stage"}).click();
    await expect(page.getByText(/The final invoice awaits confirmed part prices/)).toBeVisible();
    if (width === 1440 || width === 360) await snapshot(page, `landing-${width}`);
  }
});

test("a mechanic clarifies both missing prices before issuing the ₹1,030 invoice", async ({ page }) => {
  await start(page, "Complete Repair");
  await phrase(page);
  await expect(page.getByText(/brake pads ka (unit )?price/i).first()).toBeVisible();
  await phrase(page);
  await expect(page.getByText(/engine oil ka (unit )?price/i).first()).toBeVisible();
  await phrase(page);
  expect((await storedJob(page)).entries).toHaveLength(0);
  await action(page, "Confirm entries").click();
  await expect(page.getByText(/₹\s*1,030/).first()).toBeVisible();
  await snapshot(page, "confirmed-job");
  await page.reload();
  await action(page, "Owner review").click();
  await action(page, "Issue invoice").click();
  await action(page, "Confirm invoice").click();
  await expect(page.getByText(/₹\s*1,030/).first()).toBeVisible();
  await expect(page.getByText(/copy whatsapp bill/i).first()).toBeVisible();
  const invoice = (await storedJob(page)).invoice;
  expect(invoice?.total).toBe(103000);
  expect(invoice?.items.map(e => e.paise)).toEqual([28000, 45000, 30000]);
  await snapshot(page, "issued-receipt");
});

test("low confidence rejects the update and offers a retry at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await start(page, "Noisy Garage");
  const before = (await storedJob(page)).entries;
  await phrase(page);
  await expect(page.getByText(/awaaz saaf nahi aayi/i).first()).toBeVisible();
  await expect(action(page, "Confirm entries")).toHaveCount(0);
  await expect(page.getByText(/₹\s*0/).first()).toBeVisible();
  expect((await storedJob(page)).entries).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await action(page, "Retry").click();
  await expect(page.getByRole("textbox", { name: /type a repair update/i })).toBeFocused();
});

test("correction replaces the labour price and pending approval stays outside the bill", async ({ page }) => {
  await start(page, "Correction and Approval");
  await phrase(page);
  await action(page, "Confirm entries").click();
  await phrase(page);
  await action(page, "Confirm entries").click();
  await phrase(page);
  await action(page, "Confirm entries").click();
  await action(page, "Owner review").click();
  await expect(page.getByText(/chain sprocket/i).first()).toBeVisible();
  await expect(page.getByText(/₹\s*200/).first()).toBeVisible();
  await action(page, "Issue invoice").click();
  await action(page, "Confirm invoice").click();
  await expect(page.getByText(/₹\s*200/).first()).toBeVisible();
  await expect(page.getByText(/copy whatsapp bill/i).first()).toBeVisible();
  const job = await storedJob(page);
  expect(job.entries.filter(e => e.name === "Labour").map(e => e.paise)).toEqual([20000]);
  expect(job.entries.find(e => e.name === "Chain sprocket")).toMatchObject({ completed: false, approval: "pending" });
  expect(job.invoice?.items.map(e => e.name)).toEqual(["Labour"]);
  expect(job.invoice?.total).toBe(20000);
});

test("a customer-approved sprocket becomes chargeable only after completion and pricing", async ({ page }) => {
  await start(page, "Correction and Approval");
  for (let i = 0; i < 3; i++) {
    await phrase(page);
    await action(page, "Confirm entries").click();
  }
  await action(page, "Owner review").click();
  page.once("dialog", dialog => dialog.accept("Ravi agreed by phone"));
  await action(page, "Record customer approval").click();
  await expect(action(page, "Mark completed")).toBeVisible();
  expect((await storedJob(page)).entries.find(e => e.name === "Chain sprocket")).toMatchObject({
    approval: "approved", completed: false, paise: null,
  });
  await action(page, "Mark completed").click();
  const sprocket = page.locator(".entry").filter({ hasText: "Chain sprocket" });
  await expect(sprocket).toContainText("Price missing");
  page.once("dialog", dialog => dialog.accept("650"));
  await sprocket.getByRole("button", { name: "Edit price", exact: true }).click();
  await expect(sprocket).toContainText("₹650");
  await action(page, "Issue invoice").click();
  await action(page, "Confirm invoice").click();
  await expect(page.getByText(/copy whatsapp bill/i).first()).toBeVisible();
  expect((await storedJob(page)).invoice?.total).toBe(85000);
});



