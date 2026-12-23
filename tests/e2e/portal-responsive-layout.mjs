import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});

const mockSupabase = "export function createClient() {\n  const user = {\n    id: \"portal-responsive-visual-user\",\n    email: \"portal.visual@example.test\",\n    user_metadata: { display_name: \"Cliente\" }\n  };\n  const session = { access_token: \"visual-only-token\", token_type: \"bearer\", user };\n  return {\n    auth: {\n      getSession: async () => ({ data: { session }, error: null }),\n      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),\n      signOut: async () => ({ error: null })\n    }\n  };\n}";

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.route("https://esm.sh/@supabase/supabase-js@2", route =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript; charset=utf-8",
      headers: { "access-control-allow-origin": "*" },
      body: mockSupabase
    })
  );

  const response = await page.goto(new URL("/portal/", BASE_URL).href, {
    waitUntil: "domcontentloaded",
    timeout: 20000
  });
  assert.ok(response && response.status() < 400, "O Portal deve abrir sem erro HTTP.");
  await page.locator("#portalApp").waitFor({ state: "visible", timeout: 10000 });
  const areaClientCssHref = await page.locator('link[rel="stylesheet"][href*="/css/area-cliente.css"]').getAttribute("href");
  assert.ok(areaClientCssHref && areaClientCssHref.includes("20261223-portal-cards-v1"),
    "O Portal precisa carregar a versão atualizada da folha da área do cliente.");
  assert.equal(await page.locator(".portal-grid--personal .portal-card").count(), 6,
    "O Portal deve exibir os seis destinos previstos.");

  const widths = [320, 390, 430, 560, 561, 768, 980, 1024, 1366];
  const measurements = [];

  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    ));

    const measured = await page.evaluate(() => {
      const grid = document.querySelector(".portal-grid--personal");
      const cards = [...grid.querySelectorAll(":scope > .portal-card")];
      const style = getComputedStyle(grid);
      const ctaHeights = cards.map(card =>
        card.querySelector(".portal-card-main-link")?.getBoundingClientRect().height ?? 0
      );
      const cardWidths = cards.map(card => card.getBoundingClientRect().width);
      return {
        columns: style.gridTemplateColumns.trim().split(" ").filter(Boolean).length,
        cardCount: cards.length,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        gridWidth: grid.clientWidth,
        gridScrollWidth: grid.scrollWidth,
        ctaHeights,
        cardWidths
      };
    });

    assert.equal(measured.cardCount, 6, "A quantidade de cartões não pode variar em " + width + "px.");
    assert.ok(measured.documentWidth <= measured.viewportWidth + 1,
      "O Portal apresenta rolagem horizontal em " + width + "px.");
    assert.ok(measured.gridScrollWidth <= measured.gridWidth + 1,
      "A grade ultrapassa seu contêiner em " + width + "px.");

    if (width <= 560) {
      assert.equal(measured.columns, 1,
        "Celulares devem apresentar uma coluna única em " + width + "px.");
      assert.ok(measured.ctaHeights.every(height => height >= 44),
        "Os links dos cartões devem ter alvos de toque de pelo menos 44px em " + width + "px.");
    } else if (width <= 980) {
      assert.equal(measured.columns, 2,
        "Tablets devem apresentar duas colunas em " + width + "px.");
    } else {
      assert.ok(measured.cardWidths[0] > measured.cardWidths[2],
        "O destaque dos cartões de conta deve ser preservado no desktop em " + width + "px.");
    }

    measurements.push({ width, columns: measured.columns, ctaMinHeight: Math.min(...measured.ctaHeights) });
  }

  assert.deepEqual(pageErrors, [], "O Portal não deve gerar erros JavaScript.");
  console.log(JSON.stringify({ ok: true, measurements }));
  await page.close();
} finally {
  await browser.close();
}
