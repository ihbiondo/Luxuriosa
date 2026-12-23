import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

try {
  const response = await page.goto(BASE_URL + "/digital/", { waitUntil: "domcontentloaded" });
  assert.equal(response?.status(), 200, "A página Luxuriosa Digital deve abrir.");

  await page.locator("#ageConfirm").waitFor({ state: "visible", timeout: 15000 });
  await page.locator("#ageConfirm").click();

  await page.waitForFunction(
    () => document.querySelectorAll("#cards .experience-card").length === 48,
    null,
    { timeout: 15000 }
  );

  assert.match(await page.locator("#count").textContent(), /48 cartas/);

  await page.locator('#filters [data-filter="duplas"]').click();
  await page.waitForFunction(
    () => document.querySelectorAll("#cards .experience-card").length === 14,
    null,
    { timeout: 5000 }
  );
  await page.locator('#filters [data-filter="todos"]').click();

  await page.locator('#cards [data-card="KS-001"]').click();
  await page.locator("#cardDialog:not([hidden])").waitFor({ state: "visible", timeout: 5000 });
  assert.equal(await page.locator("#faceHint").textContent(), "FRENTE DA CARTA");

  await page.locator("#flipCard").click();
  await page.locator(".card-back-locked").waitFor({ state: "visible", timeout: 5000 });
  assert.equal(await page.locator("#faceHint").textContent(), "VERSO · PRÉVIA");
  assert.match(await page.locator("#cardFace").innerText(), /CONTEÚDO RESERVADO/i);
  assert.match(await page.locator("#accessStatus").textContent(), /Prévia aberta/);

  await page.locator(".dialog-close").click();

  await page.locator('#cards [data-card="KS-048"]').click();
  await page.locator("#cardDialog:not([hidden])").waitFor({ state: "visible", timeout: 5000 });
  assert.equal(await page.locator("#cardFace .sculpture-figure").count(), 7, "A carta de sete participantes deve renderizar sete figuras.");
  await page.locator(".dialog-close").click();

  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 960 });
    const metrics = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth
    }));
    assert.ok(
      metrics.document <= metrics.viewport && metrics.body <= metrics.viewport,
      "A página Digital não pode ter rolagem horizontal em " + width + " px: " + JSON.stringify(metrics)
    );
  }

  const kamaResponse = await page.goto(BASE_URL + "/digital/kama-sutra/", { waitUntil: "domcontentloaded" });
  assert.equal(kamaResponse?.status(), 200, "A rota da coleção Kama Sutra deve abrir.");
  await page.waitForFunction(() => document.querySelectorAll("#cards .experience-card").length === 48, null, { timeout: 15000 });
  assert.match(await page.locator("#count").textContent(), /48 cartas/);
  assert.equal(await page.locator("body").evaluate(node => node.classList.contains("kama-red-theme")), true);

  assert.deepEqual(pageErrors, [], "A página Digital não deve gerar exceções JavaScript.");
  console.log("Kama Sutra Digital: 48 cartas, filtros, artes de 1 a 7 pessoas, verso protegido e sete larguras responsivas: PASS.");
} finally {
  await browser.close();
}
