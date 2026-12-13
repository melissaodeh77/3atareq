import { afterAll, beforeAll, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../dist/modules/auth/auth.service.js";
import { ReminderClock } from "../dist/modules/notifications/notification.module.js";
import { api, fixture, headers, password } from "./support.mjs";

let env;
let admin;
let staff;
let owner;
let another;
let clock;

const auth = (method, path, token) =>
  env.http[method](api + path).set(headers(token));
const notices = "/customers/me/notifications";
const login = async (email) =>
  (
    await env.http
      .post(api + "/auth/login")
      .send({ email, password })
      .expect(200)
  ).body.accessToken;
async function register(email) {
  return (
    await env.http
      .post(api + "/auth/register")
      .send({ email, password })
      .expect(201)
  ).body.accessToken;
}

beforeAll(async () => {
  env = await fixture();
  clock = env.app.get(ReminderClock);
  await env.database.collection("users").insertOne({
    email: "analytics-admin@example.test",
    role: "admin",
    status: "active",
    passwordHash: await hashPassword(password),
  });
  admin = await login("analytics-admin@example.test");
  await auth("post", "/admin/branches", admin)
    .send({
      slug: "verified-fixture",
      nameAr: "فرع اختبار",
      nameEn: "Test branch",
      coordinateStatus: "verified",
      coordinateSource: "Isolated integration fixture",
      coordinates: { latitude: 0, longitude: 0 },
    })
    .expect(201);
  await auth("post", "/admin/branches", admin)
    .send({
      slug: "unverified-fixture",
      nameAr: "فرع",
      nameEn: "Pending branch",
    })
    .expect(201);
  for (const [slug, category, priceMinorUnits] of [
    ["cappuccino", "drink", 1200],
    ["chocolate-chunk", "cookie", 700],
  ]) {
    await auth("post", "/admin/products", admin)
      .send({ slug, nameAr: slug, nameEn: slug, category, priceMinorUnits })
      .expect(201);
  }
  await auth("post", "/admin/staff", admin)
    .send({
      email: "analytics-staff@example.test",
      password,
      displayName: "Fixture cashier",
      branches: ["verified-fixture"],
      canAdjust: true,
    })
    .expect(201);
  staff = await login("analytics-staff@example.test");
  owner = await register("notice-owner@example.test");
  another = await register("notice-other@example.test");
  await auth("patch", "/customers/me/onboarding", owner)
    .send({ favoriteDrink: "cappuccino" })
    .expect(200);
}, 180000);
afterAll(async () => {
  await env?.stop();
});

test("nearby notices enforce opt-in, privacy, quiet hours, ownership and independent cooldown", async () => {
  const branchId = "verified-fixture";
  const intercept = (token = owner) => auth("post", notices + "/nearby", token);
  const active = new Date();
  active.setUTCHours(10, 0, 0, 0);
  clock.now = () => active;
  const consent = await intercept().send({ branchId }).expect(200);
  expect(consent.body.reason).toBe("CONSENT_REQUIRED");
  await auth("patch", "/customers/me/preferences", owner)
    .send({
      locationEnabled: true,
      locationReminders: true,
    })
    .expect(200);
  await intercept().send({ branchId, latitude: 0, longitude: 0 }).expect(400);
  const night = new Date(active);
  night.setUTCHours(21, 0, 0, 0);
  clock.now = () => night;
  expect((await intercept().send({ branchId }).expect(200)).body.reason).toBe(
    "QUIET_HOURS",
  );
  clock.now = () => active;
  expect(
    (await intercept().send({ branchId: "unverified-fixture" }).expect(200))
      .body.reason,
  ).toBe("BRANCH_UNAVAILABLE");
  const repeated = await Promise.all(
    Array.from({ length: 4 }, () => intercept().send({ branchId }).expect(200)),
  );
  const delivered = repeated
    .map((result) => result.body.notification)
    .filter(Boolean);
  expect(delivered).toHaveLength(1);
  const [notice] = delivered;
  expect(notice).toMatchObject({
    branchId,
    template: "nearby-branch",
    recommendationId: null,
  });
  expect(
    repeated.filter(({ body }) => body.reason === "COOLDOWN"),
  ).toHaveLength(3);
  await auth("patch", `${notices}/${notice.id}/read`, another).expect(404);
  await auth("get", notices, another).expect(({ body }) =>
    expect(body.items).toHaveLength(0),
  );
  await auth("get", notices + "/unread", owner).expect(200, { count: 1 });
  await auth("post", `${notices}/${notice.id}/events`, owner)
    .send({ type: "generated" })
    .expect(400);
  await auth("post", `${notices}/${notice.id}/events`, owner)
    .send({ type: "presented" })
    .expect(204);
  await auth("patch", `${notices}/${notice.id}/read`, owner).expect(204);
  await auth("get", notices + "/unread", owner).expect(200, { count: 0 });
  await auth("delete", notices, owner).expect(204);
  expect(
    await env.database.collection("notification_events").countDocuments(),
  ).toBe(0);
  expect((await intercept().send({ branchId }).expect(200)).body.reason).toBe(
    "COOLDOWN",
  );
});

test("a price change does not consume a code and exact retries return the original receipt", async () => {
  const branchId = "verified-fixture";
  const token = (
    await auth("post", "/customers/me/purchase-tokens", owner).expect(201)
  ).body;
  const requestKey = randomUUID();
  const purchase = (expectedUnitPriceMinorUnits) =>
    auth("post", "/staff/purchases", staff)
      .set("Idempotency-Key", requestKey)
      .send({
        branchId,
        code: token.fallbackCode,
        items: [
          { productId: "cappuccino", quantity: 1, expectedUnitPriceMinorUnits },
        ],
      });
  await purchase(1000)
    .expect(409)
    .expect(({ body }) => expect(body.code).toBe("PRICE_CHANGED"));
  const first = await purchase(1200).expect(201);
  const repeat = await purchase(1200).expect(200);
  expect(first.body.id).toBe(repeat.body.id);
  await purchase(1201).expect(409);
});

test("operational analytics return aggregates and exclude synthetic purchases", async () => {
  const purchases = env.database.collection("purchases");
  const real = await purchases.findOne({ source: "staff-recorded" });
  const { _id, reference, staffId, tokenId, idempotencyKey, ...snapshot } =
    real;
  await purchases.insertOne({
    ...snapshot,
    reference: "SYNTHETIC-ANALYTICS-TEST",
    source: "synthetic",
    dataset: "analytics-fixture",
  });
  await auth("get", "/admin/analytics", owner).expect(403);
  await auth("get", "/admin/analytics?from=2026-02-30", admin).expect(400);
  const response = await auth("get", "/admin/analytics", admin).expect(200);
  expect(response.body.executive).toMatchObject({
    eligibleTransactions: 1,
    recordedValueMinor: 1200,
    cookieTransactions: 0,
  });
  expect(response.body.funnel).toMatchObject({
    coffee: 1,
    converted: 0,
    repeat: 0,
  });
  expect(response.body.comparison.eligibleTransactions).toBeNull();
  expect(JSON.stringify(response.body)).not.toContain(
    "notice-owner@example.test",
  );
  const cookieSnapshot = {
    ...snapshot,
    totalMinorUnits: 700,
    subtotalMinorUnits: 700,
    items: [
      {
        productId: "chocolate-chunk",
        nameAr: "كوكي",
        nameEn: "Chocolate chunk",
        category: "cookie",
        quantity: 1,
        unitPriceMinorUnits: 700,
        lineTotalMinorUnits: 700,
      },
    ],
  };
  await purchases.insertMany([
    {
      ...cookieSnapshot,
      reference: "ANALYTICS-HISTORICAL-COOKIE",
      purchasedAt: new Date(+real.purchasedAt - 31 * 86_400_000),
    },
    { ...cookieSnapshot, reference: "ANALYTICS-CURRENT-COOKIE-A" },
    { ...cookieSnapshot, reference: "ANALYTICS-CURRENT-COOKIE-B" },
  ]);
  const metrics = (await auth("get", "/admin/analytics", admin).expect(200))
    .body;
  expect(metrics.purchases.products).toContainEqual(
    expect.objectContaining({
      _id: "chocolate-chunk",
      transactions: 2,
      customers: 1,
      repeatCustomers: 1,
    }),
  );
  expect(metrics.purchases.branches).toContainEqual(
    expect.objectContaining({
      _id: "verified-fixture",
      count: 3,
      customers: 1,
      firstCookies: 0,
    }),
  );
  expect(metrics.comparison.eligibleTransactions).toBe(2);
  expect(metrics.certificates).toMatchObject({
    eligibleCustomers: 1,
    approaching: 0,
    achieved: 0,
  });
  const report = await auth(
    "get",
    "/admin/analytics/report?productId=chocolate-chunk",
    admin,
  )
    .expect(200)
    .expect("Content-Type", /text\/csv/);
  expect(report.text).toContain('"eligibleTransactions","2"');
  expect(report.text).toContain(
    '"products","chocolate-chunk","repeatCustomers","1"',
  );
  await purchases.deleteOne({ reference: "SYNTHETIC-ANALYTICS-TEST" });
});
