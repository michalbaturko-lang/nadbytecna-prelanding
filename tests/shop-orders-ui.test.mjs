import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { adminHtml } from "../lib/admin-html.mjs";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const files = {
  "/admin.js": "src/admin.js",
  "/admin.css": "src/admin.css",
  "/admin-client.js": "src/admin-client.js",
  "/admin-client.css": "src/admin-client.css",
  "/admin-pkce.js": "src/admin-pkce.js",
  "/admin-session.js": "src/admin-session.js",
  "/admin-mail-labels.js": "src/admin-mail-labels.js",
  "/favicon.svg": "src/favicon.svg",
};

function stats() {
  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0 }));
  const empty = { orders: 0, units: 0, czk: 0, average_czk: 0, by_currency: {} };
  return {
    generatedAt: "2026-12-14T08:00:00.000Z",
    sync: {},
    today: empty,
    total: empty,
    countries: { CZ: { orders: 0, czk: 0 }, SK: { orders: 0, czk: 0 } },
    daily: [],
    hourly,
    shipping: [],
    status: { paid: 0, pending: 0, cancelled: 0, refunded: 0 },
    sources: [],
    last: null,
    traffic: null,
  };
}

function row(name, createdAt, customer, title, quantity, amount, payment, fulfillment) {
  return {
    id: name,
    name,
    createdAt,
    customer,
    items: [{ title, quantity, ticket: title.includes("Vstupenka") }],
    itemsTruncated: false,
    amount,
    currency: "CZK",
    payment,
    fulfillment,
    cancelled: false,
    test: false,
  };
}

const orders = {
  ok: true,
  customerAccess: true,
  truncated: false,
  ticketsSold: 4,
  ticketsPaid: 3,
  ticketsAwaiting: 1,
  generatedAt: "2026-12-14T08:00:00.000Z",
  shop: [
    row("#1001", "2026-12-01T10:00:00.000Z", "Anna Nová", "Parfém", 1, 1111, "PAID", "FULFILLED"),
    row("#1003", "2026-12-14T15:00:00.000Z", "Eva Malá", "Parfém", 2, 2222, "PENDING", "UNFULFILLED"),
    row("#1002", "2026-12-10T09:00:00.000Z", "Beata Tichá", "Parfém", 1, 1111, "PAID", "UNFULFILLED"),
  ],
  tickets: [
    row("#2001", "2026-12-02T08:00:00.000Z", "Cyril Veselý", "Vstupenka Nadbytečná party", 2, 4422, "PAID", "UNFULFILLED"),
    row("#2003", "2026-12-13T18:00:00.000Z", "Dana Krátká", "Vstupenka Nadbytečná party", 1, 2211, "PAID", "FULFILLED"),
    row("#2002", "2026-12-05T12:00:00.000Z", "Emil Dlouhý", "Vstupenka Nadbytečná party", 1, 2211, "PENDING", "UNFULFILLED"),
  ],
};

const initBody = {
  categories: [],
  user: { email: "admin@example.com" },
  aiEnabled: false,
  counts: { new: 0, in_progress: 0, acute: 0, waiting: 0, publish: 0, week: 0, month: 0, signups: 0 },
};

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/admin" || url.pathname === "/admin/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(adminHtml());
    }
    if (url.pathname === "/config.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end('window.NADBYTECNA_SUPABASE={url:"https://offline.supabase.invalid",key:"synthetic-public"};');
    }
    const file = files[url.pathname];
    if (!file) {
      res.statusCode = 404;
      return res.end("");
    }
    const abs = path.join(root, file);
    if (!fs.existsSync(abs)) {
      res.statusCode = 404;
      return res.end("");
    }
    res.setHeader("Content-Type", file.endsWith(".css") ? "text/css" : file.endsWith(".svg") ? "image/svg+xml" : "text/javascript");
    fs.createReadStream(abs).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({
      url: "http://127.0.0.1:" + server.address().port,
      close: () => new Promise((done) => server.close(done)),
    }));
  });
}

async function openAdmin(page, base, ordersBody) {
  await page.addInitScript((session) => {
    sessionStorage.setItem("nadbytecna-admin", JSON.stringify(session));
  }, { access_token: "test-token", expires_at: Date.now() + 3600000 });
  await page.route("**/api/**", async (route) => {
    let body = {};
    try { body = route.request().postDataJSON() || {}; } catch { /* bez těla */ }
    const payload = body.action === "orders" ? ordersBody : body.action === "stats" ? stats() : body.action === "init" ? initBody : body.action === "list" ? { rows: [], total: 0 } : {};
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
  await page.goto(base + "/admin/", { waitUntil: "domcontentloaded" });
  await page.locator("#admin-view-shop").click();
}

test("admin ukáže oba seznamy seřazené od nejnovější", async () => {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  try {
    for (const width of [1280, 375]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await openAdmin(page, server.url, orders);
      await page.locator("#shop-goods-title").waitFor();
      const goods = await page.locator('section[aria-labelledby="shop-goods-title"] tbody tr').evaluateAll((rows) => rows.map((row) => row.dataset.order));
      const tickets = await page.locator('section[aria-labelledby="shop-tickets-title"] tbody tr').evaluateAll((rows) => rows.map((row) => row.dataset.order));
      assert.deepEqual(goods, ["#1003", "#1002", "#1001"]);
      assert.deepEqual(tickets, ["#2003", "#2002", "#2001"]);
      await page.locator("#shop-tickets-sold").waitFor();
      assert.match(await page.locator("#shop-tickets-sold").innerText(), /4 prodané vstupenky/);
      assert.match(await page.locator("#shop-tickets-split").innerText(), /3 zaplacené/);
      assert.match(await page.locator("#shop-tickets-split").innerText(), /1 čeká na platbu/);
      assert.match(await page.locator("body").innerText(), /čekají na platbu, třeba převodem/);
      assert.match(await page.locator("body").innerText(), /Eva Malá/);
      assert.match(await page.locator("body").innerText(), /Parfém × 2/);
      assert.match(await page.locator("body").innerText(), /Vstupenka Nadbytečná party × 1/);
      assert.match(await page.locator("body").innerText(), /Čeká na platbu/);
      assert.match(await page.locator("body").innerText(), /Doručeno/);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      assert.equal(overflow, true, "šířka " + width);
      const shot = "/opt/cursor/artifacts/shop-orders-" + width + ".png";
      await page.screenshot({ path: shot, fullPage: true });
      await page.close();
    }
    const missing = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    missing.on("pageerror", (error) => errors.push(error.message));
    await openAdmin(missing, server.url, { ok: false, reason: "shop_not_configured", message: "Přehled objednávek nejde načíst, protože v tomto nasazení není nastavený přístup k Shopify. Aplikace potřebuje oprávnění read_orders." });
    await missing.locator(".shop-orders-note").waitFor();
    const note = await missing.locator(".shop-orders-note").innerText();
    assert.match(note, /není nastavený přístup k Shopify/);
    assert.match(note, /read_orders/);
    assert.equal(await missing.locator("#shop-goods-title").count(), 0);
    assert.equal(await missing.locator(".shop-metrics").count(), 1);
    await missing.screenshot({ path: "/opt/cursor/artifacts/shop-orders-missing.png", fullPage: true });
    await missing.close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await server.close();
  }
});
