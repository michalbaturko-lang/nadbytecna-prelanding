// Živý seznam objednávek pro admin. Čte Shopify Admin GraphQL (stejný token jako dorovnání).
// Jméno zákazníka jde jen do odpovědi pro přihlášeného admina, ne do shop_orders a ne do logu.
import { fail } from "./admin-server.mjs";
import { shopConfig, shopifyAdminGraphql } from "./shop-stats.mjs";

export const TICKET_HANDLE = "vstupenka-nadbytecna-party";
const PAGE_SIZE = 50;
// 20×50 = 1000 objednávek od nejnovější. Obchod běží od 11. 11. 2026 a read_orders
// vrací 60 dní, takže se sem vejdou všechny vstupenky a ještě zbývá rezerva.
// Víc stránek by se nevešlo do limitu funkce (45 s), když je Shopify pomalé.
const MAX_PAGES = 20;
// Platné stavy jsou jen open, closed a cancelled. status:any GraphQL nepřijímá.
// Filtr je proto žádá všechny, aby výchozí výběr uzavřené nebo zrušené nevynechal.
const ORDER_SEARCH = "status:open OR status:closed OR status:cancelled";
// Zaplaceno včetně částečné úhrady a částečné vratky. Zbytek (pending, authorized
// i další neuzavřené stavy) čeká na platbu: převod se do Shopify nepropisuje.
const PAID_PAYMENT = new Set(["PAID", "PARTIALLY_PAID", "PARTIALLY_REFUNDED"]);

export const SHOP_ORDER_MESSAGES = {
  shop_not_configured: "Přehled objednávek nejde načíst, protože v tomto nasazení není nastavený přístup k Shopify. Používá se SHOPIFY_STORE_DOMAIN a dvojice SHOPIFY_CLIENT_ID a SHOPIFY_CLIENT_SECRET, případně záložní SHOPIFY_ADMIN_TOKEN. Aplikace potřebuje oprávnění read_orders.",
  shop_scope: "Shopify čtení objednávek odmítlo. Aplikace VERY VERA potřebuje oprávnění read_orders.",
  shop_unavailable: "Shopify teď objednávky nevrátilo. Zkuste přehled za chvíli obnovit.",
};

const fold = (value) => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function isTicketLine(line) {
  const handle = String(line?.product?.handle || "").trim().toLowerCase();
  if (handle === TICKET_HANDLE) return true;
  const sku = String(line?.sku || "").trim().toLowerCase();
  if (sku === TICKET_HANDLE) return true;
  const text = fold(`${line?.name || ""} ${line?.title || ""} ${line?.sku || ""}`);
  if (text.includes(TICKET_HANDLE)) return true;
  const title = fold(line?.name || line?.title || "").replace(/\s+-\s+default title$/, "").trim();
  if (title === "vstupenka") return true;
  return text.includes("vstupenk") && (text.includes("nadbytec") || text.includes("party"));
}

function lineTitle(line) {
  const title = String(line?.name || line?.title || "Položka").replace(/\s+/g, " ").trim().replace(/\s+-\s+Default Title$/i, "");
  return (title || "Položka").slice(0, 180);
}

function whole(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

function orderedQty(line) {
  return whole(line?.quantity, 0);
}

function soldQty(line) {
  if (line?.currentQuantity == null || line.currentQuantity === "") return orderedQty(line);
  return whole(line.currentQuantity, 0);
}

function personName(node) {
  const raw = node?.customer?.displayName || node?.billingAddress?.name || "";
  const name = String(raw).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  return name ? name.slice(0, 120) : null;
}

function moneyOf(set) {
  const presentment = set?.presentmentMoney;
  const shop = set?.shopMoney;
  const src = presentment && presentment.amount != null ? presentment : shop || {};
  const amount = Number(src.amount);
  const currency = String(src.currencyCode || "CZK").toUpperCase();
  return {
    amount: Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "CZK",
  };
}

function mapOrder(node) {
  if (!node?.legacyResourceId || !Number.isFinite(Date.parse(node.createdAt))) return null;
  const money = moneyOf(node.currentTotalPriceSet);
  const lines = node.lineItems?.nodes || [];
  return {
    id: String(node.legacyResourceId),
    name: String(node.name || "#" + node.legacyResourceId).slice(0, 40),
    createdAt: new Date(node.createdAt).toISOString(),
    customer: personName(node),
    items: lines.slice(0, 50).map((line) => ({
      title: lineTitle(line),
      quantity: orderedQty(line),
      soldQty: soldQty(line),
      ticket: isTicketLine(line),
    })),
    itemsTruncated: Boolean(node.lineItems?.pageInfo?.hasNextPage || lines.length > 50),
    amount: money.amount,
    currency: money.currency,
    payment: node.displayFinancialStatus ? String(node.displayFinancialStatus).slice(0, 40) : null,
    fulfillment: node.displayFulfillmentStatus ? String(node.displayFulfillmentStatus).slice(0, 40) : null,
    cancelled: Boolean(node.cancelledAt),
    test: node.test === true,
  };
}

function byNewest(a, b) {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || String(b.name).localeCompare(String(a.name));
}

function publish(order) {
  return {
    id: order.id,
    name: order.name,
    createdAt: order.createdAt,
    customer: order.customer,
    items: order.items.map(({ title, quantity, ticket }) => ({ title, quantity, ticket })),
    itemsTruncated: order.itemsTruncated,
    amount: order.amount,
    currency: order.currency,
    payment: order.payment,
    fulfillment: order.fulfillment,
    cancelled: order.cancelled,
    test: order.test,
  };
}

function ticketPieces(order, ticketItems) {
  if (order.cancelled || order.test) return { paid: 0, awaiting: 0 };
  const qty = ticketItems.reduce((sum, item) => sum + item.soldQty, 0);
  return PAID_PAYMENT.has(order.payment) ? { paid: qty, awaiting: 0 } : { paid: 0, awaiting: qty };
}

// E-shop = objednávky se zbožím (nebo bez položek). Vstupenky = objednávky s produktem večírku.
// Objednávka, která má obojí, je v obou seznamech. Řazení je od nejnovější.
// Součet kusů vynechá jen zrušené a testovací objednávky. Vrácené kusy jsou v soldQty.
export function splitOrders(nodes) {
  const mapped = (nodes || []).map(mapOrder).filter(Boolean).sort(byNewest);
  const shop = [];
  const tickets = [];
  let ticketsPaid = 0;
  let ticketsAwaiting = 0;
  for (const order of mapped) {
    const ticketItems = order.items.filter((item) => item.ticket);
    const hasGoods = order.items.some((item) => !item.ticket) || order.items.length === 0;
    if (ticketItems.length) {
      tickets.push(publish(order));
      const pieces = ticketPieces(order, ticketItems);
      ticketsPaid += pieces.paid;
      ticketsAwaiting += pieces.awaiting;
    }
    if (hasGoods) shop.push(publish(order));
  }
  return { shop, tickets, ticketsSold: ticketsPaid + ticketsAwaiting, ticketsPaid, ticketsAwaiting };
}

function ordersQuery({ customer, withProduct, withCurrent }) {
  const line = ["title", "name", "quantity", withCurrent ? "currentQuantity" : "", "sku", withProduct ? "product{handle}" : ""].filter(Boolean).join(" ");
  const who = customer ? "customer{displayName} billingAddress{name}" : "";
  return `query($after:String,$q:String!){orders(first:${PAGE_SIZE},after:$after,query:$q,sortKey:CREATED_AT,reverse:true){pageInfo{hasNextPage endCursor}nodes{legacyResourceId name createdAt cancelledAt test displayFinancialStatus displayFulfillmentStatus currentTotalPriceSet{shopMoney{amount currencyCode}presentmentMoney{amount currencyCode}} ${who} lineItems(first:50){pageInfo{hasNextPage}nodes{${line}}}}}}`;
}

function orderVariables(after) {
  return { after, q: ORDER_SEARCH };
}

function errorText(body) {
  const errors = body && Array.isArray(body.errors) ? body.errors : [];
  return errors.map((error) => String((error && error.message) || "")).join("\n").toLowerCase();
}

function hasOrders(body) {
  return Boolean(body && body.data && body.data.orders && Array.isArray(body.data.orders.nodes));
}

function classify(body, shape) {
  if (hasOrders(body)) return "ok";
  const text = errorText(body);
  if (shape.customer && /customer|billingaddress|billing address|not approved to access|personally identifiable/.test(text)) return "customer";
  if (shape.withProduct && /read_products|product field|field 'product'|field \"product\"/.test(text)) return "product";
  if (shape.withCurrent && /currentquantity/.test(text)) return "quantity";
  if (/read_orders|access denied for orders|required access: `?read_orders/.test(text)) return "scope";
  return "other";
}

function customerBlocked(body) {
  return /customer|billingaddress|billing address|not approved to access|personally identifiable/.test(errorText(body));
}

export async function fetchShopOrderLists(cfg, fetchImpl = fetch) {
  let shape = { customer: true, withProduct: true, withCurrent: true };
  let first = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const body = await shopifyAdminGraphql(cfg, ordersQuery(shape), orderVariables(null), fetchImpl);
    const kind = classify(body, shape);
    if (kind === "ok") { first = body; break; }
    if (kind === "customer") { shape = { ...shape, customer: false }; continue; }
    if (kind === "product") { shape = { ...shape, withProduct: false }; continue; }
    if (kind === "quantity") { shape = { ...shape, withCurrent: false }; continue; }
    if (kind === "scope") throw fail(403, "shop_scope");
    throw fail(502, "shop_unavailable");
  }
  if (!first) throw fail(502, "shop_unavailable");

  const query = ordersQuery(shape);
  const nodes = [];
  let page = first;
  let truncated = false;
  for (let i = 0; i < MAX_PAGES; i++) {
    const conn = page.data.orders;
    nodes.push(...conn.nodes);
    if (!conn.pageInfo?.hasNextPage) break;
    const cursor = conn.pageInfo.endCursor;
    if (!cursor || i === MAX_PAGES - 1) { truncated = true; break; }
    page = await shopifyAdminGraphql(cfg, query, orderVariables(cursor), fetchImpl);
    if (classify(page, shape) !== "ok") throw fail(502, "shop_unavailable");
  }
  const lists = splitOrders(nodes);
  const named = lists.shop.some((row) => row.customer) || lists.tickets.some((row) => row.customer);
  const customerAccess = named || (shape.customer && !customerBlocked(first));
  return { ...lists, customerAccess, truncated, generatedAt: new Date().toISOString() };
}

export async function shopOrderOverview({ env = process.env, fetchImpl = fetch, now = new Date() } = {}) {
  let cfg;
  try { cfg = shopConfig(env); }
  catch (error) {
    if (error && error.code === "shop_not_configured") {
      return { ok: false, reason: "shop_not_configured", message: SHOP_ORDER_MESSAGES.shop_not_configured };
    }
    throw error;
  }
  try {
    const overview = await fetchShopOrderLists(cfg, fetchImpl);
    overview.generatedAt = now.toISOString();
    return { ok: true, ...overview };
  } catch (error) {
    const reason = error && error.code;
    if (reason && SHOP_ORDER_MESSAGES[reason]) return { ok: false, reason, message: SHOP_ORDER_MESSAGES[reason] };
    throw error;
  }
}
