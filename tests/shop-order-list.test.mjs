import test from "node:test";
import assert from "node:assert/strict";
import { splitOrders, fetchShopOrderLists, shopOrderOverview, TICKET_HANDLE } from "../lib/shop-order-list.mjs";
import adminShop from "../api/admin-shop.js";

const SECRET_EMAIL = "anna.tajna@example.com";
const SECRET_PHONE = "+420777111222";
const SECRET_ADDRESS = "Tajná 9";
const SECRET_NOTE = "SECRET-NOTE";
const PII = [SECRET_EMAIL, SECRET_PHONE, SECRET_ADDRESS, SECRET_NOTE, "Secretová"];

function order(over = {}) {
  return {
    legacyResourceId: "1001",
    name: "#1001",
    createdAt: "2026-12-01T10:00:00.000Z",
    cancelledAt: null,
    test: false,
    displayFinancialStatus: "PAID",
    displayFulfillmentStatus: "UNFULFILLED",
    currentTotalPriceSet: {
      shopMoney: { amount: "1111.00", currencyCode: "CZK" },
      presentmentMoney: { amount: "1111.00", currencyCode: "CZK" },
    },
    customer: { displayName: "Anna Nová", email: SECRET_EMAIL, phone: SECRET_PHONE },
    billingAddress: { name: "Anna Nová", address1: SECRET_ADDRESS, firstName: "Anna", lastName: "Secretová" },
    lineItems: { pageInfo: { hasNextPage: false }, nodes: [perfumeLine()] },
    email: SECRET_EMAIL,
    note: SECRET_NOTE,
    ...over,
  };
}

function perfumeLine(over = {}) {
  return { title: "Parfém", name: "Parfém - Default Title", quantity: 1, currentQuantity: 1, sku: "PARFEM", product: { handle: "very-vera-parfem" }, ...over };
}

function ticketLine(over = {}) {
  return { title: "Vstupenka", name: "Vstupenka Nadbytečná party", quantity: 1, currentQuantity: 1, sku: "", product: { handle: TICKET_HANDLE }, ...over };
}

function page(nodes, { hasNextPage = false, endCursor = null, errors = null, orders = true } = {}) {
  const body = orders
    ? { data: { orders: { pageInfo: { hasNextPage, endCursor }, nodes } }, ...(errors ? { errors } : {}) }
    : { data: { orders: null }, errors: errors || [{ message: "no orders" }] };
  return { ok: true, status: 200, json: async () => body, text: async () => "" };
}

const cfg = { domain: "qhq4hi-z0.myshopify.com", token: "shpat_test_token", version: "2025-10" };

test("rozdělí zboží a vstupenky a seřadí od nejnovější", () => {
  const lists = splitOrders([
    order({ legacyResourceId: "1", name: "#1001", createdAt: "2026-12-01T10:00:00Z" }),
    order({ legacyResourceId: "3", name: "#1003", createdAt: "2026-12-14T15:00:00Z", lineItems: { nodes: [perfumeLine(), ticketLine({ quantity: 2, currentQuantity: 2 })] } }),
    order({ legacyResourceId: "2", name: "#1002", createdAt: "2026-12-10T09:00:00Z" }),
    order({ legacyResourceId: "9", name: "#2002", createdAt: "2026-12-13T18:00:00Z", lineItems: { nodes: [ticketLine()] } }),
    order({ legacyResourceId: "8", name: "#2001", createdAt: "2026-12-02T08:00:00Z", lineItems: { nodes: [ticketLine({ name: "Vstupenka", title: "Vstupenka", product: null })] } }),
    order({ legacyResourceId: "7", createdAt: "not-a-date" }),
  ]);
  assert.deepEqual(lists.shop.map((row) => row.name), ["#1003", "#1002", "#1001"]);
  assert.deepEqual(lists.tickets.map((row) => row.name), ["#1003", "#2002", "#2001"]);
  assert.equal(lists.shop[0].items[0].title, "Parfém");
  assert.equal(lists.tickets[2].items[0].title, "Vstupenka");
  const text = JSON.stringify(lists);
  for (const secret of PII) assert.equal(text.includes(secret), false, secret);
  assert.match(text, /Anna Nová/);
});

test("vstupenky počítají zaplacené i čekající platby, bez zrušených, testovacích a vrácených kusů", () => {
  const lists = splitOrders([
    order({ name: "#A", lineItems: { nodes: [ticketLine({ quantity: 2, currentQuantity: 2 })] } }),
    order({ name: "#B", lineItems: { nodes: [ticketLine({ quantity: 2, currentQuantity: 1 })] } }),
    order({ name: "#C", displayFinancialStatus: "PENDING", lineItems: { nodes: [ticketLine({ quantity: 4, currentQuantity: 4 })] } }),
    order({ name: "#H", displayFinancialStatus: "AUTHORIZED", lineItems: { nodes: [ticketLine({ quantity: 3, currentQuantity: 3 })] } }),
    order({ name: "#D", cancelledAt: "2026-12-03T00:00:00Z", displayFinancialStatus: "PENDING", lineItems: { nodes: [ticketLine({ quantity: 1, currentQuantity: 1 })] } }),
    order({ name: "#E", test: true, displayFinancialStatus: "PENDING", lineItems: { nodes: [ticketLine({ quantity: 5, currentQuantity: 5 })] } }),
    order({ name: "#F", displayFinancialStatus: "REFUNDED", lineItems: { nodes: [ticketLine({ quantity: 1, currentQuantity: 0 })] } }),
    order({ name: "#G", lineItems: { nodes: [ticketLine({ name: "Vstupenka Nadbytečná party", product: null, sku: TICKET_HANDLE, quantity: 1, currentQuantity: 1 })] } }),
  ]);
  assert.equal(lists.ticketsPaid, 4);
  assert.equal(lists.ticketsAwaiting, 7);
  assert.equal(lists.ticketsSold, 11);
  assert.equal(lists.tickets.find((row) => row.name === "#B").items[0].quantity, 2);
  assert.equal(lists.tickets.find((row) => row.name === "#C").payment, "PENDING");
  assert.equal(lists.shop.length, 0);
});

test("načte stránky od Shopify a při chybějícím jméně zopakuje dotaz bez osobních polí", async () => {
  const queries = [];
  const older = order({ legacyResourceId: "1", name: "#1001", createdAt: "2026-12-01T10:00:00Z", customer: null, billingAddress: null });
  const newer = order({ legacyResourceId: "2", name: "#2002", createdAt: "2026-12-14T12:00:00Z", customer: null, billingAddress: null, lineItems: { nodes: [ticketLine({ product: null, name: "Vstupenka Nadbytečná party" })] } });
  const fetchImpl = async (_url, init) => {
    const payload = JSON.parse(init.body);
    const query = payload.query;
    queries.push(query);
    assert.equal(init.headers["X-Shopify-Access-Token"], "shpat_test_token");
    assert.equal(payload.variables.q, "status:open OR status:closed OR status:cancelled");
    assert.doesNotMatch(query, /email|phone|address1|firstName|lastName/);
    if (queries.length === 1) {
      assert.match(query, /customer\{displayName\}/);
      return page([], { orders: false, errors: [{ message: "This app is not approved to access the Customer object." }] });
    }
    assert.equal(query.includes("customer{"), false);
    assert.equal(query.includes("billingAddress"), false);
    if (!payload.variables.after) return page([older], { hasNextPage: true, endCursor: "cursor-1" });
    assert.equal(payload.variables.after, "cursor-1");
    return page([newer], { hasNextPage: false });
  };
  const overview = await fetchShopOrderLists(cfg, fetchImpl);
  assert.equal(queries.length, 3);
  assert.match(queries[0], /sortKey:CREATED_AT,reverse:true/);
  assert.match(queries[1], /sortKey:CREATED_AT,reverse:true/);
  assert.equal(overview.customerAccess, false);
  assert.deepEqual(overview.shop.map((row) => row.name), ["#1001"]);
  assert.deepEqual(overview.tickets.map((row) => row.name), ["#2002"]);
  assert.equal(overview.ticketsSold, 1);
  assert.equal(overview.ticketsPaid, 1);
  assert.equal(overview.ticketsAwaiting, 0);
  assert.equal(JSON.stringify(overview).includes("shpat_test_token"), false);
});

test("bez read_products pozná vstupenku podle názvu a bez read_orders vrátí hlášku", async () => {
  let step = 0;
  const deniedProduct = async () => {
    step += 1;
    if (step === 1) return page([], { orders: false, errors: [{ message: "Access denied for product field. Required access: read_products access scope." }] });
    return page([order({ lineItems: { nodes: [{ title: "Vstupenka", name: "Vstupenka Nadbytečná party", quantity: 2, currentQuantity: 2 }] } })]);
  };
  const named = await fetchShopOrderLists(cfg, deniedProduct);
  assert.equal(named.tickets.length, 1);
  assert.equal(named.ticketsSold, 2);
  assert.equal(named.ticketsPaid, 2);
  assert.equal(named.ticketsAwaiting, 0);
  assert.equal(named.shop.length, 0);

  const scoped = await shopOrderOverview({
    env: { SHOPIFY_STORE_DOMAIN: "qhq4hi-z0.myshopify.com", SHOPIFY_ADMIN_TOKEN: "shpat_test_token" },
    fetchImpl: async () => page([], { orders: false, errors: [{ message: "Access denied for orders field. Required access: read_orders access scope." }] }),
  });
  assert.equal(scoped.ok, false);
  assert.equal(scoped.reason, "shop_scope");
  assert.match(scoped.message, /read_orders/);
  assert.equal(scoped.message.includes("shpat_test_token"), false);
});

test("bez nastavení Shopify se Shopify nevolá a odpověď je srozumitelná", async () => {
  let called = false;
  const overview = await shopOrderOverview({ env: {}, fetchImpl: async () => { called = true; return page([]); } });
  assert.equal(called, false);
  assert.equal(overview.ok, false);
  assert.equal(overview.reason, "shop_not_configured");
  assert.match(overview.message, /SHOPIFY_STORE_DOMAIN/);
  assert.match(overview.message, /SHOPIFY_CLIENT_ID/);
  assert.match(overview.message, /read_orders/);
  const down = await shopOrderOverview({
    env: { SHOPIFY_STORE_DOMAIN: "qhq4hi-z0.myshopify.com", SHOPIFY_ADMIN_TOKEN: "shpat_test_token" },
    fetchImpl: async () => ({ ok: false, status: 503, text: async () => "upstream", json: async () => ({}) }),
  });
  assert.equal(down.ok, false);
  assert.equal(down.reason, "shop_unavailable");
});

test("vstupenka za čtvrtou stránkou se ještě načte a započte", async () => {
  let pages = 0;
  const fetchImpl = async (_url, init) => {
    const payload = JSON.parse(init.body);
    pages += 1;
    assert.equal(payload.variables.q, "status:open OR status:closed OR status:cancelled");
    const index = pages;
    if (index < 5) {
      return page([order({
        legacyResourceId: String(1000 + index),
        name: "#1" + index,
        createdAt: "2026-12-0" + index + "T10:00:00Z",
        lineItems: { pageInfo: { hasNextPage: false }, nodes: [perfumeLine()] },
      })], { hasNextPage: true, endCursor: "cursor-" + index });
    }
    return page([order({
      legacyResourceId: "2005",
      name: "#2005",
      createdAt: "2026-11-20T10:00:00Z",
      lineItems: { pageInfo: { hasNextPage: false }, nodes: [ticketLine({ quantity: 3, currentQuantity: 3 })] },
    })], { hasNextPage: false });
  };
  const overview = await fetchShopOrderLists(cfg, fetchImpl);
  assert.equal(pages, 5);
  assert.equal(overview.truncated, false);
  assert.equal(overview.ticketsSold, 3);
  assert.equal(overview.tickets.some((row) => row.name === "#2005"), true);
});

test("admin endpoint bez přihlášení objednávky odmítne", async () => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  await adminShop({ method: "POST", headers: { host: "nadbytecna.cz" }, body: { action: "orders" } }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body, JSON.stringify({ error: "auth" }));
  assert.equal(res.body.includes("shpat"), false);
  assert.equal(res.body.includes("customer"), false);
  assert.equal(res.body.includes("tickets"), false);
});
