import { afterAll, beforeAll, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { hashPassword } from "../dist/modules/auth/auth.service.js";
import { api, fixture, headers, password } from "./support.mjs";

let env;
let admin;
let staff;
let otherStaff;

function post(path, token, body) {
  return env.http
    .post(api + path)
    .set(headers(token))
    .send(body);
}
function get(path, token) {
  return env.http.get(api + path).set(headers(token));
}
async function login(email, secret = password) {
  const result = await env.http
    .post(api + "/auth/login")
    .send({ email, password: secret })
    .expect(200);
  return result.body.accessToken;
}
async function customer(name) {
  const result = await env.http
    .post(api + "/auth/register")
    .send({ email: name + "@example.test", password, nickname: name })
    .expect(201);
  return result.body.accessToken;
}
async function token(customerToken) {
  return (
    await post("/customers/me/purchase-tokens", customerToken, {}).expect(201)
  ).body;
}
const items = [
  { productId: "cappuccino", quantity: 2 },
  { productId: "chocolate-chunk", quantity: 1 },
];
function buy(
  operator,
  code,
  key = randomUUID(),
  lines = items,
  branchId = "academy",
) {
  return post("/staff/purchases", operator, {
    code,
    items: lines,
    branchId,
  }).set("Idempotency-Key", key);
}
async function branch(slug, name) {
  await post("/admin/branches", admin, {
    slug,
    nameAr: name,
    nameEn: name,
  }).expect(201);
}
async function product(slug, name, category, priceMinorUnits) {
  await post("/admin/products", admin, {
    slug,
    nameAr: name,
    nameEn: name,
    category,
    priceMinorUnits,
  }).expect(201);
}

beforeAll(async () => {
  env = await fixture();
  await env.database.collection("users").insertOne({
    role: "admin",
    status: "active",
    email: "admin@example.test",
    passwordHash: await hashPassword(password),
  });
  admin = await login("admin@example.test");
  await branch("academy", "Academy");
  await branch("rafidia", "Rafidia");
  await product("cappuccino", "Cappuccino", "drink", 1200);
  await product("chocolate-chunk", "Chocolate chunk", "cookie", 700);
  await post("/admin/staff", admin, {
    email: "staff@example.test",
    password,
    displayName: "Academy cashier",
    branches: ["academy"],
    canAdjust: true,
  }).expect(201);
  await post("/admin/staff", admin, {
    email: "other@example.test",
    password,
    displayName: "Rafidia cashier",
    branches: ["rafidia"],
  }).expect(201);
  staff = await login("staff@example.test");
  otherStaff = await login("other@example.test");
}, 180000);
afterAll(async () => {
  await env?.stop();
});

test("customer profiles persist while staff and customer routes enforce role, branch and ownership", async () => {
  await post("/admin/products", admin, {
    slug: "espresso",
    nameAr: "Espresso",
    nameEn: "Espresso",
    category: "cookie",
    priceMinorUnits: 800,
  }).expect(400);
  const owner = await customer("Nour");
  const stranger = await customer("Mira");
  await get("/admin/staff", owner).expect(403);
  await get("/staff/me", owner).expect(403);
  await get("/customers/me", staff).expect(403);
  await get("/customers/me/purchases/not-an-id", owner).expect(400);
  const profile = await env.http
    .patch(api + "/customers/me/onboarding")
    .set(headers(owner))
    .send({
      favoriteDrink: "cappuccino",
      cookieExperience: "never",
      entrySource: "cup-qr",
    })
    .expect(200);
  expect(profile.body.declared).toMatchObject({
    favoriteDrink: "cappuccino",
    cookieExperience: "never",
  });
  expect(profile.body.completedAt).toBeTruthy();
  await env.http
    .patch(api + "/customers/me/preferences")
    .set(headers(owner))
    .send({ recommendations: true, role: "staff" })
    .expect(400);
  const issued = await token(owner);
  await post("/staff/purchase-tokens/resolve", owner, {
    branchId: "academy",
    code: issued.qrPayload,
  }).expect(403);
  await post("/staff/purchase-tokens/resolve", otherStaff, {
    branchId: "academy",
    code: issued.qrPayload,
  }).expect(403);
  const resolved = await post("/staff/purchase-tokens/resolve", staff, {
    branchId: "academy",
    code: issued.fallbackCode,
  }).expect(200);
  expect(resolved.body).toEqual({
    nickname: "Nour",
    expiresAt: issued.expiresAt,
  });
  const key = randomUUID();
  const sale = await buy(staff, issued.qrPayload, key).expect(201);
  expect(sale.body).toMatchObject({
    subtotalMinorUnits: 3100,
    totalMinorUnits: 3100,
    discountMinorUnits: 0,
    verificationStatus: "verified",
    status: "completed",
  });
  expect(sale.body.items).toHaveLength(2);
  expect(sale.body).not.toHaveProperty("tokenId");
  const repeat = await buy(
    staff,
    issued.fallbackCode,
    key,
    [...items].reverse(),
  ).expect(200);
  expect(repeat.body.id).toBe(sale.body.id);
  await buy(staff, issued.qrPayload, key, [items[0]]).expect(409);
  await buy(staff, issued.qrPayload).expect(409);
  await get("/customers/me/purchases/" + sale.body.id, owner).expect(200);
  await get("/customers/me/purchases/" + sale.body.id, stranger).expect(404);
  await get("/staff/purchases/" + sale.body.id, otherStaff).expect(404);
  await get("/staff/purchases?branchId=academy", otherStaff).expect(403);
  await get("/customers/me/purchases?limit=101", owner).expect(400);
  expect(
    await env.database
      .collection("purchases")
      .countDocuments({ _id: new ObjectId(sale.body.id) }),
  ).toBe(1);
  expect(
    await env.database
      .collection("purchase_tokens")
      .findOne({ _id: new ObjectId(issued.tokenId) }),
  ).toMatchObject({
    status: "consumed",
    purchaseId: new ObjectId(sale.body.id),
  });
  expect(
    await env.database
      .collection("audit_logs")
      .findOne({ entityId: sale.body.id, operation: "purchase.recorded" }),
  ).toBeTruthy();
});

test("concurrent real transactions consume a token once and roll back a rejected audit insert", async () => {
  const owner = await customer("Concurrent");
  const issued = await token(owner);
  const both = await Promise.all([
    buy(staff, issued.qrPayload),
    buy(staff, issued.fallbackCode),
  ]);
  expect(both.map((row) => row.status).sort()).toEqual([201, 409]);
  expect(
    await env.database
      .collection("purchases")
      .countDocuments({ tokenId: new ObjectId(issued.tokenId) }),
  ).toBe(1);
  const next = await token(owner);
  try {
    await env.database.command({
      collMod: "audit_logs",
      validator: { operation: { $ne: "purchase.recorded" } },
    });
    await buy(staff, next.qrPayload).expect(500);
    expect(
      await env.database
        .collection("purchases")
        .countDocuments({ tokenId: new ObjectId(next.tokenId) }),
    ).toBe(0);
    expect(
      await env.database
        .collection("purchase_tokens")
        .findOne({ _id: new ObjectId(next.tokenId) }),
    ).toMatchObject({ status: "issued" });
  } finally {
    await env.database.command({ collMod: "audit_logs", validator: {} });
  }
  await buy(staff, next.qrPayload).expect(201);
});

test("expired, revoked, malformed and inactive inputs are rejected; snapshots survive changes and refunds", async () => {
  const owner = await customer("Rami");
  const stranger = await customer("Leila");
  const expired = await token(owner);
  await env.database
    .collection("purchase_tokens")
    .updateOne(
      { _id: new ObjectId(expired.tokenId) },
      { $set: { expiresAt: new Date(0) } },
    );
  await buy(staff, expired.qrPayload).expect(410);
  const issued = await token(owner);
  await env.http
    .delete(api + "/customers/me/purchase-tokens/" + issued.tokenId)
    .set(headers(stranger))
    .expect(404);
  await env.http
    .delete(api + "/customers/me/purchase-tokens/" + issued.tokenId)
    .set(headers(owner))
    .expect(204);
  await buy(staff, issued.qrPayload).expect(409);
  const active = await token(owner);
  await buy(staff, active.qrPayload, undefined, [
    { ...items[0], price: 1 },
  ]).expect(400);
  await buy(staff, active.qrPayload, undefined, [
    { ...items[0], quantity: 0 },
  ]).expect(400);
  await env.http
    .patch(api + "/admin/branches/academy")
    .set(headers(admin))
    .send({ active: false })
    .expect(200);
  await buy(staff, active.qrPayload).expect(409);
  await env.http
    .patch(api + "/admin/branches/academy")
    .set(headers(admin))
    .send({ active: true })
    .expect(200);
  const sale = await buy(staff, active.qrPayload).expect(201);
  await env.http
    .patch(api + "/admin/products/chocolate-chunk")
    .set(headers(admin))
    .send({ nameEn: "Renamed cookie", priceMinorUnits: 990, active: false })
    .expect(200);
  const next = await token(owner);
  await buy(staff, next.qrPayload).expect(409);
  const historic = await get(
    "/customers/me/purchases/" + sale.body.id,
    owner,
  ).expect(200);
  expect(
    historic.body.items.find(
      ({ productId }) => productId === "chocolate-chunk",
    ),
  ).toMatchObject({
    name: { en: "Chocolate chunk" },
    unitPriceMinorUnits: 700,
  });
  await post("/staff/purchases/" + sale.body.id + "/refund", otherStaff, {
    reason: "customer-request",
  }).expect(404);
  await post("/staff/purchases/" + sale.body.id + "/refund", staff, {
    reason: "customer-request",
  }).expect(200);
  await post("/staff/purchases/" + sale.body.id + "/refund", staff, {
    reason: "customer-request",
  }).expect(409);
  const record = await get(
    "/customers/me/purchases/" + sale.body.id,
    owner,
  ).expect(200);
  expect(record.body).toMatchObject({
    status: "refunded",
    transition: { from: "completed", to: "refunded" },
  });
  expect(
    await env.database
      .collection("audit_logs")
      .findOne({ entityId: sale.body.id, operation: "purchase.refunded" }),
  ).toBeTruthy();
  const cancelled = await buy(staff, next.qrPayload, undefined, [
    items[0],
  ]).expect(201);
  await post("/staff/purchases/" + cancelled.body.id + "/cancel", staff, {
    reason: "cashier-error",
  }).expect(200);
});
