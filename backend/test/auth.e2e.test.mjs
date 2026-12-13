import { afterAll, beforeAll, expect, test } from "@jest/globals";
import { SignJWT } from "jose";
import { api, fixture, headers, origin, password } from "./support.mjs";

let env;
beforeAll(async () => {
  env = await fixture();
}, 180000);
afterAll(async () => {
  await env?.stop();
});

function register(email) {
  return env.http
    .post(api + "/auth/register")
    .set("Origin", origin)
    .send({ email, password, nickname: "Nour" });
}
const cookie = (response) => response.headers["set-cookie"][0].split(";")[0];

test("health, MongoDB replica set, indexes, headers and OpenAPI work", async () => {
  await env.http.get(api + "/health/live").expect(200, { status: "live" });
  const result = await env.http
    .get(api + "/health/ready")
    .expect(200, { status: "ready" });
  expect(result.headers["x-request-id"]).toMatch(/^[a-f0-9-]{36}$/);
  expect(result.headers["x-content-type-options"]).toBe("nosniff");
  expect(
    (await env.database.collection("users").indexes()).some(
      (index) => index.name === "user_email" && index.unique,
    ),
  ).toBe(true);
  const spec = await env.http.get("/api/docs-json").expect(200);
  expect(
    spec.body.paths[api + "/auth/register"].post.requestBody,
  ).toBeDefined();
  expect(spec.body.components.schemas.ApiErrorDto).toBeDefined();
  await env.http.get("/api/docs").redirects(1).expect(200);
});

test("registration authenticates a customer and never accepts a role or exposes password data", async () => {
  const created = await register("NOUR@example.test").expect(201);
  expect(created.body.user).toMatchObject({
    email: "nour@example.test",
    role: "customer",
    emailVerified: false,
  });
  expect(created.body).not.toHaveProperty("refreshToken");
  expect(created.body.user).not.toHaveProperty("passwordHash");
  expect(created.headers["set-cookie"][0]).toMatch(
    /HttpOnly.*SameSite=Strict/i,
  );
  const user = await env.database
    .collection("users")
    .findOne({ email: "nour@example.test" });
  expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  expect(
    await env.database
      .collection("customer_profiles")
      .findOne({ userId: user._id }),
  ).toMatchObject({
    recommendations: false,
    promotions: false,
    locationReminders: false,
  });
  const session = await env.database
    .collection("refresh_sessions")
    .findOne({ userId: user._id });
  expect(session.digest).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(session)).not.toContain(cookie(created).split("=")[1]);
  await register("nour@example.test").expect(409);
  await env.http
    .post(api + "/auth/register")
    .send({ email: "bad@example.test", password, role: "admin" })
    .expect(400);
  await env.http
    .get(api + "/auth/me")
    .set(headers(created.body.accessToken))
    .expect(200);
  await env.http.get(api + "/auth/me").expect(401);
  await env.http
    .post(api + "/auth/login")
    .send({ email: "wrong@example.test", password })
    .expect(401);
  await env.http
    .post(api + "/auth/login")
    .send({ email: "nour@example.test", password })
    .expect(200);
});

test("rotated refresh reuse invalidates the family and logout revokes access", async () => {
  const auth = await register("session@example.test").expect(201);
  const old = cookie(auth);
  await env.http
    .post(api + "/auth/refresh")
    .set("Cookie", old)
    .expect(403);
  const rotated = await env.http
    .post(api + "/auth/refresh")
    .set("Origin", origin)
    .set("Cookie", old)
    .expect(200);
  expect(cookie(rotated)).not.toBe(old);
  const reused = await env.http
    .post(api + "/auth/refresh")
    .set("Origin", origin)
    .set("Cookie", old)
    .expect(401);
  expect(reused.body.code).toBe("SESSION_REUSED");
  await env.http
    .get(api + "/auth/me")
    .set(headers(rotated.body.accessToken))
    .expect(401);
  const other = await env.http
    .post(api + "/auth/login")
    .send({ email: "session@example.test", password })
    .expect(200);
  await env.http
    .post(api + "/auth/logout")
    .set("Origin", origin)
    .set("Cookie", cookie(other))
    .expect(204);
  await env.http
    .get(api + "/auth/me")
    .set(headers(other.body.accessToken))
    .expect(401);
});

test("rejects expired access, hostile origins, oversized JSON and repeated login attempts", async () => {
  const auth = await register("security@example.test").expect(201);
  const expired = await new SignJWT({
    sid: "00000000-0000-0000-0000-000000000000",
  })
    .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
    .setIssuer("atareeq-api")
    .setAudience("atareeq-web")
    .setSubject(auth.body.user.id)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) - 1)
    .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET));
  await env.http
    .get(api + "/auth/me")
    .set(headers(expired))
    .expect(401);
  await env.http
    .get(api + "/health/live")
    .set("Origin", "https://example.test")
    .expect(403);
  await env.http
    .post(api + "/auth/login")
    .send({ filler: "z".repeat(70000) })
    .expect(413);
  let status = 0;
  for (let attempt = 0; attempt < 12 && status !== 429; attempt++) {
    const response = await env.http
      .post(api + "/auth/login")
      .send({ email: "rate@example.test", password });
    status = response.status;
  }
  expect(status).toBe(429);
});
