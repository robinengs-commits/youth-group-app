import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { PAST_UNPUBLISHED } from "../lib/group/news-status.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
let html = "";

async function bundle() {
  if (html) return html;
  const dir = await mkdtemp(path.join(tmpdir(), "news-board-"));
  const outDir = path.join(dir, "dist");
  await build({
    configFile: false,
    root,
    plugins: [react()],
    resolve: {
      alias: [
        { find: "@/components/media-image", replacement: path.join(root, "src/components/media-image.stub.ts") },
        { find: "@", replacement: path.join(root, "src") },
      ],
    },
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "error",
    build: {
      outDir,
      emptyOutDir: true,
      lib: {
        entry: path.join(root, "src/components/news-board.harness.tsx"),
        formats: ["iife"],
        name: "NewsHarness",
        fileName: "harness",
      },
    },
  });
  const js = await readFile(path.join(outDir, "harness.iife.js"), "utf8");
  html = `<!doctype html><html><body><div id="root"></div><script>window.process={env:{NODE_ENV:"production"}};</script><script>${js}</script></body></html>`;
  return html;
}

async function page() {
  const browser = await chromium.launch({ headless: true });
  const tab = await browser.newPage();
  tab.on("pageerror", (err) => console.error("pageerror", err));
  await tab.setContent(await bundle(), { waitUntil: "load" });
  await tab.waitForSelector("#past h3", { timeout: 10_000 });
  return { tab, browser };
}

describe("news leader board", () => {
  it("shows the expired badge, message and a disabled Upublisert dropdown", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#past li");
      await card.getByText("Utløpt").waitFor();
      assert.match(await card.innerText(), /Utløpt/);
      assert.match(await card.innerText(), new RegExp(PAST_UNPUBLISHED.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      const select = card.locator("select");
      assert.equal(await select.isDisabled(), true);
      assert.equal(await select.inputValue(), "skjult");
      assert.equal(await select.locator("option:checked").innerText(), "Upublisert");
    } finally {
      await browser.close();
    }
  });

  it("hides the badge when the open date moves forward and shows it again when it moves back", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#edit li");
      await card.getByRole("button", { name: "Sommerfesten" }).click();
      const date = card.locator("input[type=date]");
      await date.fill("2026-11-20");
      await card.getByText("Utløpt").waitFor();
      assert.equal(await card.locator("select").isDisabled(), true);
      assert.equal(await card.locator("select").inputValue(), "skjult");
      await date.fill("2026-12-18");
      assert.equal(await card.getByText("Utløpt").count(), 0);
      assert.equal(await card.locator("select").isDisabled(), false);
    } finally {
      await browser.close();
    }
  });

  it("updates the badge, message and dropdown together when publish is refused", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#force li");
      assert.equal(await card.getByText("Utløpt").count(), 0);
      await card.locator("select").selectOption("alle");
      await card.getByText("Utløpt").waitFor();
      assert.match(await card.innerText(), /Datoen har passert/);
      assert.equal(await card.locator("select").isDisabled(), true);
      assert.equal(await card.locator("select").inputValue(), "skjult");
      assert.match(await tab.locator("#force").innerText(), /upublisert/);
    } finally {
      await browser.close();
    }
  });

  it("marks a still-open page when the Oslo date rolls past the post", async () => {
    const { tab, browser } = await page();
    try {
      const section = tab.locator("#midnight");
      assert.equal(await section.getByText("Utløpt").count(), 0);
      await section.getByRole("button", { name: "Neste dag" }).click();
      await section.getByText("Utløpt").waitFor();
      assert.equal(await section.locator("select").isDisabled(), true);
      assert.equal(await section.locator("select").inputValue(), "skjult");
      assert.match(await section.innerText(), /Datoen har passert/);
    } finally {
      await browser.close();
    }
  });

  it("asks before Lukk throws away unsaved edits", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#dirty li");
      await card.getByRole("button", { name: "Utkast" }).click();
      await card.locator("input").first().fill("Endret tittel");
      tab.once("dialog", (dialog) => {
        assert.equal(dialog.message(), "Du har ulagrede endringer. Vil du lukke uten å lagre?");
        void dialog.dismiss();
      });
      await card.getByRole("button", { name: "Lukk" }).click();
      assert.equal(await card.locator("input").first().inputValue(), "Endret tittel");
      tab.once("dialog", (dialog) => {
        assert.equal(dialog.message(), "Du har ulagrede endringer. Vil du lukke uten å lagre?");
        void dialog.accept();
      });
      await card.getByRole("button", { name: "Lukk" }).click();
      assert.equal(await card.locator("input[type=date]").count(), 0);
    } finally {
      await browser.close();
    }
  });

  it("stays on the page when Dato is cleared, and does not save", async () => {
    const { tab, browser } = await page();
    const errors: string[] = [];
    tab.on("pageerror", (err) => errors.push(String(err)));
    try {
      const card = tab.locator("#clear li");
      await card.getByRole("button", { name: "Tøm dato" }).click();
      await card.getByLabel("Tittel").fill("Endret tittel");
      await card.getByLabel("Tekst").fill("Endret tekst");
      await card.locator("input[type=date]").evaluate((el) => {
        const input = el as HTMLInputElement;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        setter?.call(input, "");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await card.getByText("Skriv inn en dato.").waitFor();
      const text = await tab.locator("body").innerText();
      assert.equal(text.includes("Noe gikk galt"), false);
      assert.equal(text.includes("Invalid time value"), false);
      assert.equal(await card.getByLabel("Tittel").inputValue(), "Endret tittel");
      assert.equal(await card.getByLabel("Tekst").inputValue(), "Endret tekst");
      assert.equal(await card.getByText("Utløpt").count(), 0);
      const before = await tab.evaluate(() => (window as unknown as { __newsSaves?: unknown[] }).__newsSaves?.length ?? 0);
      await card.getByRole("button", { name: "Lagre" }).click();
      assert.equal(await card.getByLabel("Tittel").count(), 1);
      const after = await tab.evaluate(() => (window as unknown as { __newsSaves?: unknown[] }).__newsSaves?.length ?? 0);
      assert.equal(after, before);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });

  it("restores the stored audience when an expired date moves to today, and publishes on save", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#keep li");
      await card.getByRole("button", { name: "Behold synlighet" }).click();
      assert.equal(await card.locator("select").inputValue(), "skjult");
      assert.equal(await card.locator("select").isDisabled(), true);
      const before = await tab.evaluate(() => (window as unknown as { __newsSaves?: unknown[] }).__newsSaves?.length ?? 0);
      await card.locator("input[type=date]").fill("2026-11-21");
      assert.equal(await card.locator("select").isDisabled(), false);
      assert.equal(await card.locator("select").inputValue(), "alle");
      assert.equal(await card.getByText("Utløpt").count(), 0);
      const mid = await tab.evaluate(() => (window as unknown as { __newsSaves?: unknown[] }).__newsSaves?.length ?? 0);
      assert.equal(mid, before);
      await card.getByRole("button", { name: "Lagre" }).click();
      const saves = await tab.evaluate(() => (window as unknown as { __newsSaves?: { postedOn: string; audience: string }[] }).__newsSaves ?? []);
      assert.equal(saves.at(-1)?.postedOn, "2026-11-21");
      assert.equal(saves.at(-1)?.audience, "alle");
    } finally {
      await browser.close();
    }
  });

  it("keeps a deliberately hidden past post unpublished when the date moves to today", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#restore li");
      await card.getByRole("button", { name: "Glemt synlighet" }).click();
      await card.locator("input[type=date]").fill("2026-11-21");
      assert.equal(await card.locator("select").inputValue(), "skjult");
      assert.equal(await card.locator("select").isDisabled(), false);
      await card.getByRole("button", { name: "Lagre" }).click();
      const saves = await tab.evaluate(() => (window as unknown as { __newsSaves?: { audience: string; postedOn: string }[] }).__newsSaves ?? []);
      assert.equal(saves.at(-1)?.audience, "skjult");
      assert.equal(saves.at(-1)?.postedOn, "2026-11-21");
    } finally {
      await browser.close();
    }
  });

  it("shows a hint when saving would leave a current post unpublished, without a second banner", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#hint li");
      await card.getByRole("button", { name: "Stille utkast" }).click();
      assert.match(await card.innerText(), /forblir upublisert/);
      assert.equal(await card.getByText("Datoen har passert").count(), 0);
      assert.equal(await card.getByRole("alert").count(), 0);
      await card.getByRole("button", { name: "Lagre" }).click();
      assert.equal(await tab.locator("#hint").getByRole("alert").count(), 0);
      const saves = await tab.evaluate(() => (window as unknown as { __newsSaves?: { audience: string }[] }).__newsSaves ?? []);
      assert.equal(saves.at(-1)?.audience, "skjult");
    } finally {
      await browser.close();
    }
  });

  async function typeDate(tab: Page, selector: string, value: string) {
    await tab.locator(selector).evaluate((el, next) => {
      const input = el as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, next);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
  }

  it("does not publish a hidden draft when the year is typed through past dates", async () => {
    const { tab, browser } = await page();
    try {
      const card = tab.locator("#type li");
      await card.getByRole("button", { name: "Skjult utkast" }).click();
      await typeDate(tab, "#type input[type=date]", "0002-12-01");
      await card.getByText("Utløpt").waitFor();
      await typeDate(tab, "#type input[type=date]", "0020-12-01");
      await typeDate(tab, "#type input[type=date]", "0202-12-01");
      await typeDate(tab, "#type input[type=date]", "2027-12-01");
      assert.equal(await card.locator("input[type=date]").inputValue(), "2027-12-01");
      assert.equal(await card.getByText("Utløpt").count(), 0);
      assert.equal(await card.locator("select").inputValue(), "skjult");
      assert.equal(await card.locator("select").isDisabled(), false);
      await card.getByRole("button", { name: "Lagre" }).click();
      const saves = await tab.evaluate(() => (window as unknown as { __newsSaves?: { audience: string; postedOn: string }[] }).__newsSaves ?? []);
      assert.equal(saves.at(-1)?.postedOn, "2027-12-01");
      assert.equal(saves.at(-1)?.audience, "skjult");
    } finally {
      await browser.close();
    }
  });

  it("keeps a new post's audience when the date moves from past to future", async () => {
    const { tab, browser } = await page();
    try {
      const section = tab.locator("#type");
      await section.getByRole("button", { name: "Ny kunngjøring" }).click();
      const editor = section.locator("li", { hasText: "Ny kunngjøring" });
      assert.equal(await editor.locator("select").inputValue(), "skjult");
      await typeDate(tab, "#type li:has-text('Ny kunngjøring') input[type=date]", "2026-11-01");
      await typeDate(tab, "#type li:has-text('Ny kunngjøring') input[type=date]", "2026-12-01");
      assert.equal(await editor.locator("select").inputValue(), "skjult");
      assert.equal(await editor.locator("select").isDisabled(), false);
    } finally {
      await browser.close();
    }
  });
});
