import { expect, test, type Page } from "@playwright/test";

type Harness = {
  reply(text: string, confidence?: number): void;
  fail(code: string): void;
  replayLate(text: string): void;
  readonly closed: number;
  readonly stops: number;
  readonly starts: number;
};
declare global {
  interface Window { speechHarness: Harness }
}
async function mockSpeech(page: Page) {
  await page.addInitScript(() => {
    let closed = 0, starts = 0, stops = 0;
    let current: MockSpeech | undefined;
    let late: MockSpeech["onresult"];
    class MockSpeech {
      onstart?: () => void;
      onend?: () => void;
      onerror?: (error: { error: string }) => void;
      onresult?: (event: { results: unknown[] }) => void;
      start() {
        starts++;
        current = this;
        this.onstart?.();
      }
      stop() {
        stops++;
        this.onend?.();
      }
      abort() {
        if (this.onresult) late = this.onresult;
      }
    }
    const result = (text: string, confidence?: number) => ({
      results: [{ isFinal: true, 0: { transcript: text, confidence } }],
    });
    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: MockSpeech });
    Object.defineProperty(window, "MediaRecorder", { configurable: true, value: class {
      state = "inactive";
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; }
    } });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { configurable: true,
      value: async () => ({ getTracks: () => [{ stop: () => { closed++; } }] }) });
    window.speechHarness = {
      reply: (text, confidence) => { late = current?.onresult; current?.onresult?.(result(text, confidence)); },
      fail: code => current?.onerror?.({ error: code }),
      replayLate: text => late?.(result(text, 0.95)),
      get closed() { return closed; },
      get stops() { return stops; },
      get starts() { return starts; },
    };
  });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Complete Repair", exact: true }).or(page.getByRole("link", { name: "Complete Repair", exact: true })).click();
}

async function hold(page: Page) {
  await page.getByRole("button", { name: "Hold to speak" }).focus();
  await page.keyboard.down("Space");
  await expect(page.getByRole("button", { name: /Listening/ })).toBeVisible();
}
async function reply(page: Page, confidence?: number) {
  await page.evaluate(score => window.speechHarness.reply("Labour teen sau", score), confidence);
}

test("mock speech with unknown confidence is reviewed before extraction; device is released", async ({ page }) => {
  await mockSpeech(page);
  await hold(page);
  await reply(page);
  await page.keyboard.up("Space");
  await expect(page.getByLabel("Review what was heard")).toHaveValue("Labour teen sau");
  await expect(page.getByRole("button", { name: "Confirm entries" })).toHaveCount(0);
  expect(await page.evaluate(() => window.speechHarness.closed)).toBe(1);
  await page.getByRole("button", { name: "Use this transcript" }).click();
  await page.getByRole("button", { name: "Confirm entries" }).click();
  await expect(page.getByText(/₹\s*300/).first()).toBeVisible();
});

test("mock speech with weak confidence leaves no draft and can retry", async ({ page }) => {
  await mockSpeech(page);
  await hold(page);
  await reply(page, 0.4);
  await page.keyboard.up("Space");
  await expect(page.getByText("Awaaz saaf nahi aayi, phir se bolo.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm entries" })).toHaveCount(0);
  await page.getByRole("button", { name: "Hold to retry" }).focus();
  await page.keyboard.down("Enter");
  await expect(page.getByRole("button", { name: /Listening/ })).toBeVisible();
  await reply(page, 0.9);
  await page.keyboard.up("Enter");
  await expect(page.getByRole("button", { name: "Confirm entries" })).toBeVisible();
});

test("cancel releases the device and a late provider result cannot change the job", async ({ page }) => {
  await mockSpeech(page);
  await hold(page);
  await reply(page, 0.97);
  await page.keyboard.press("Escape");
  await page.keyboard.up("Space");
  await page.evaluate(() => window.speechHarness.replayLate("Brake pads replace kiye"));
  await expect(page.getByText(/Recording cancelled/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm entries" })).toHaveCount(0);
  expect(await page.evaluate(() => window.speechHarness.closed)).toBe(1);
});

test("the recording limit stops a hold; a provider network error leaves an editable job", async ({ page }) => {
  await page.clock.install();
  await mockSpeech(page);
  await hold(page);
  await reply(page, 0.92);
  await page.clock.fastForward(20_050);
  await expect(page.getByRole("button", { name: "Confirm entries" })).toBeVisible();
  await page.keyboard.up("Space");
  expect(await page.evaluate(() => window.speechHarness.stops)).toBe(1);
  await page.getByRole("button", { name: "Cancel update" }).click();
  await hold(page);
  await page.evaluate(() => window.speechHarness.fail("network"));
  await page.keyboard.up("Space");
  await expect(page.getByText(/speech service could not connect/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm entries" })).toHaveCount(0);
});
