import { afterAll, beforeAll, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../dist/modules/auth/auth.service.js";
import {
  resetSynthetic,
  seedCatalog,
  seedSynthetic,
} from "../dist/database/seed.js";
import { api, fixture, headers, password } from "./support.mjs";
let env;
let admin;
let staff;

const credentials = (email) => ({ email, password });
const auth = (actor) => headers(actor);
const read = (actor, path) =>
  env.http.get(api + "/customers/me/" + path).set(auth(actor));
const post = (actor, path, body) =>
  env.http
    .post(api + path)
    .set(auth(actor))
    .send(body);
const patch = (actor, path, body) =>
  env.http
    .patch(api + path)
    .set(auth(actor))
    .send(body);

async function customer(name) {
  const email = name.toLowerCase() + "@example.test";
  const result = await env.http
    .post(api + "/auth/register")
    .send({ ...credentials(email), nickname: name })
    .expect(201);
  const actor = result.body.accessToken;
  await patch(actor, "/customers/me/onboarding", {
    recommendations: true,
    favoriteDrink: "cappuccino",
  }).expect(200);
  return actor;
}

async function buy(actor, cookie) {
  const token = (
    await post(actor, "/customers/me/purchase-tokens", {}).expect(201)
  ).body;
  const items = [
    { productId: "cappuccino", quantity: 1 },
    ...(cookie ? [{ productId: cookie, quantity: 1 }] : []),
  ];
  return (
    await post(staff, "/staff/purchases", {
      branchId: "academy",
      code: token.qrPayload,
      items,
    })
      .set("Idempotency-Key", randomUUID())
      .expect(201)
  ).body;
}

beforeAll(async () => {
  env = await fixture();
  await seedCatalog(env.app.get("DatabaseConnection"));
  await env.database.collection("users").insertOne({
    email: "marketing@example.test",
    role: "admin",
    status: "active",
    passwordHash: await hashPassword(password),
  });
  admin = (
    await env.http
      .post(api + "/auth/login")
      .send(credentials("marketing@example.test"))
      .expect(200)
  ).body.accessToken;
  await post(admin, "/admin/staff", {
    ...credentials("cashier@example.test"),
    displayName: "Academy cashier",
    branches: ["academy"],
    canAdjust: true,
  }).expect(201);
  staff = (
    await env.http
      .post(api + "/auth/login")
      .send(credentials("cashier@example.test"))
      .expect(200)
  ).body.accessToken;
}, 180000);
afterAll(async () => {
  await env?.stop();
});

test("qualifying coffee exposure becomes one attributed cookie purchase, then feedback and refund reconcile", async () => {
  const nour = await customer("Nour");
  const other = await customer("Karim");
  for (let step = 0; step < 3; step++) await buy(nour);
  const first = (await read(nour, "recommendations").expect(200)).body.active;
  expect(first).toMatchObject({
    type: "first-recorded-cookie-trial",
    segment: "coffee-only",
    drink: "cappuccino",
    cookie: "chocolate-chunk",
    version: 1,
  });
  const repeated = await Promise.all([
    read(nour, "recommendations").expect(200),
    read(nour, "recommendations").expect(200),
  ]);
  expect(repeated.map((result) => result.body.active.id)).toEqual([
    first.id,
    first.id,
  ]);
  const offer = (await read(nour, "offers").expect(200)).body;
  expect(offer).toMatchObject({
    status: "eligible",
    offer: { percent: 15, demonstration: true },
  });
  const eventPath = "/customers/me/recommendations/" + first.id + "/events";
  const impression = {
    type: "impression",
    surface: "home",
    key: randomUUID(),
    visibleMs: 1200,
    visibleRatio: 0.8,
  };
  await post(other, eventPath, impression).expect(404);
  await post(nour, eventPath, { ...impression, visibleMs: 500 }).expect(400);
  const observed = await post(nour, eventPath, impression).expect(200);
  expect(observed.body).toMatchObject({ accepted: true, replayed: false });
  const retried = await post(nour, eventPath, impression).expect(200);
  expect(retried.body).toMatchObject({ replayed: true });
  await post(nour, eventPath, {
    type: "converted",
    surface: "details",
    key: randomUUID(),
  }).expect(400);
  await post(nour, eventPath, {
    type: "clicked",
    surface: "details",
    key: randomUUID(),
  }).expect(200);
  const purchase = await buy(nour, first.cookie);
  expect(purchase.discountMinorUnits).toBe(0);
  const links = (await read(nour, "purchase-attributions").expect(200)).body
    .items;
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject({
    purchaseId: purchase.id,
    kind: "click-through",
    firstCookie: true,
    fullPairing: true,
    offerMatch: true,
  });
  expect((await read(nour, "offers").expect(200)).body.offer).toBeNull();
  expect(
    (await read(nour, "recommendations").expect(200)).body.active.type,
  ).toBe("first-to-repeat");
  const experience = (await read(nour, "feedback/opportunities").expect(200))
    .body.items;
  expect(experience).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        purchaseId: purchase.id,
        productId: first.cookie,
        first: true,
      }),
    ]),
  );
  await post(other, "/customers/me/feedback", {
    purchaseId: purchase.id,
    productId: first.cookie,
    rating: 2,
  }).expect(404);
  const review = (
    await post(nour, "/customers/me/feedback", {
      purchaseId: purchase.id,
      productId: first.cookie,
      rating: 2,
      reasons: [{ code: "texture", sentiment: "improvement" }],
      comment: "Too soft",
    }).expect(201)
  ).body;
  await post(nour, "/customers/me/feedback", {
    purchaseId: purchase.id,
    productId: first.cookie,
    rating: 2,
  }).expect(409);
  expect(
    (await read(nour, "taste-profile").expect(200)).body.ratings,
  ).toMatchObject({ count: 1, average: 2 });
  expect(
    (await read(nour, "recommendations").expect(200)).body.active.cookie,
  ).not.toBe(first.cookie);
  await patch(other, "/customers/me/feedback/" + review.feedbackId, {
    rating: 5,
  }).expect(404);
  await patch(nour, "/customers/me/feedback/" + review.feedbackId, {
    rating: 4,
  }).expect(200);
  expect(
    (await read(nour, "taste-profile").expect(200)).body.ratings.average,
  ).toBe(4);
  await post(staff, "/staff/purchases/" + purchase.id + "/refund", {
    reason: "customer-request",
  }).expect(200);
  expect(
    (await read(nour, "purchase-attributions").expect(200)).body.items,
  ).toHaveLength(0);
  expect(
    (await read(nour, "taste-profile").expect(200)).body.ratings.count,
  ).toBe(0);
  expect((await read(nour, "behavior").expect(200)).body).toMatchObject({
    count: 3,
    cookiePurchaseCount: 0,
  });
  expect(
    (await read(nour, "feedback").expect(200)).body.items[0],
  ).toMatchObject({ eligible: false });
  await env.http
    .delete(api + "/customers/me/feedback/" + review.feedbackId)
    .set(auth(nour))
    .expect(204);
  expect((await read(nour, "feedback").expect(200)).body.items).toHaveLength(0);
  await patch(nour, "/customers/me/preferences", {
    recommendations: false,
  }).expect(200);
  expect((await read(nour, "recommendations").expect(200)).body).toMatchObject({
    active: null,
    segment: "disabled",
  });
  await post(nour, eventPath, impression).expect(403);
  expect((await read(nour, "purchases").expect(200)).body.items).toHaveLength(
    4,
  );
});

test("fourteen and fifteen visits, concurrent issuance, refund revocation and stable restoration", async () => {
  const mira = await customer("Mira");
  const isolated = await customer("Leila");
  for (let step = 0; step < 14; step++) await buy(mira);
  let progress = (await read(mira, "certificate-progress").expect(200)).body;
  expect(progress).toMatchObject({ count: 14, remaining: 1, achieved: false });
  const sale = await buy(mira);
  const both = await Promise.all([
    read(mira, "certificates").expect(200),
    read(mira, "certificates").expect(200),
  ]);
  const [result, replay] = both.map(({ body }) => body[0]);
  expect(result).toMatchObject({
    status: "issued",
    milestoneThreshold: 15,
    milestoneReachedAt: sale.purchasedAt,
  });
  expect(replay.certificateId).toBe(result.certificateId);
  await read(isolated, "certificates/" + result.certificateId).expect(404);
  await post(staff, "/staff/purchases/" + sale.id + "/refund", {
    reason: "customer-request",
  }).expect(200);
  expect((await read(mira, "certificates").expect(200)).body[0]).toMatchObject({
    certificateId: result.certificateId,
    status: "revoked",
  });
  progress = (await read(mira, "certificate-progress").expect(200)).body;
  expect(progress.count).toBe(14);
  await buy(mira);
  const restored = (await read(mira, "certificates").expect(200)).body[0];
  expect(restored).toMatchObject({
    certificateId: result.certificateId,
    issuedAt: result.issuedAt,
    status: "issued",
  });
  const journey = (await read(mira, "journey").expect(200)).body;
  expect(journey.milestones).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: "checkpoint15",
        date: restored.milestoneReachedAt,
      }),
      expect.objectContaining({
        key: "certificateIssued",
        date: restored.issuedAt,
      }),
    ]),
  );
  expect(
    await env.database
      .collection("certificates")
      .countDocuments({ certificateId: result.certificateId }),
  ).toBe(1);
  expect(
    await env.database.collection("audit_logs").countDocuments({
      entityId: result.certificateId,
      entityType: "certificate",
    }),
  ).toBe(3);
});

test("versioned configuration and deactivation change suggestions while preserving historical snapshots", async () => {
  const rami = await customer("Rami");
  const initial = (await read(rami, "recommendations").expect(200)).body.active;
  const earned = await buy(rami, initial.cookie);
  await patch(rami, "/admin/marketing-configuration", {
    expectedVersion: 1,
    validityDays: 6,
  }).expect(403);
  const second = (
    await patch(admin, "/admin/marketing-configuration", {
      expectedVersion: 1,
      validityDays: 6,
    }).expect(200)
  ).body;
  expect(second.version).toBe(2);
  await patch(admin, "/admin/marketing-configuration", {
    expectedVersion: 1,
    validityDays: 8,
  }).expect(409);
  await patch(admin, "/admin/products/" + initial.cookie + "/status", {
    active: false,
  }).expect(200);
  expect(
    (await read(rami, "recommendations").expect(200)).body.active,
  ).toMatchObject({ version: 2 });
  expect(
    (await read(rami, "recommendations").expect(200)).body.active.cookie,
  ).not.toBe(initial.cookie);
  expect(
    (await read(rami, "purchases/" + earned.id).expect(200)).body.items.some(
      (item) => item.productId === initial.cookie,
    ),
  ).toBe(true);
  await patch(admin, "/admin/products/" + initial.cookie + "/status", {
    active: true,
  }).expect(200);
});

test("280-case synthetic seed is repeatable, serves real reads and resets its own records", async () => {
  const connection = env.app.get("DatabaseConnection");
  const started = performance.now();
  const time = "2026-12-01T12:00:00.000Z";
  const data = await seedSynthetic(
    connection,
    "benchmark",
    280,
    time,
    password,
  );
  const seedMs = Math.round(performance.now() - started);
  expect(data.transactions).toBeGreaterThan(2000);
  await seedSynthetic(connection, "benchmark", 280, time, password);
  expect(
    await env.database
      .collection("purchases")
      .countDocuments({ dataset: "benchmark" }),
  ).toBe(data.transactions);
  const logged = await env.http
    .post(api + "/auth/login")
    .send(credentials("demo.benchmark-2@example.test"))
    .expect(200);
  const beforeRead = performance.now();
  expect(
    (await read(logged.body.accessToken, "behavior").expect(200)).body.count,
  ).toBe(15);
  expect(
    (await read(logged.body.accessToken, "certificates").expect(200)).body[0]
      .status,
  ).toBe("issued");
  console.log(
    JSON.stringify({
      benchmarkProfiles: data.customers,
      ...data,
      seedMs,
      behaviorAndCertificateMs: Math.round(performance.now() - beforeRead),
    }),
  );
  const kept = await env.database
    .collection("purchases")
    .countDocuments({ dataset: { $ne: "benchmark" } });
  await resetSynthetic(connection, "benchmark");
  expect(
    await env.database
      .collection("purchases")
      .countDocuments({ dataset: "benchmark" }),
  ).toBe(0);
  expect(await env.database.collection("purchases").countDocuments()).toBe(
    kept,
  );
}, 90000);
