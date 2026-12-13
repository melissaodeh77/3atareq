import { fileURLToPath } from "node:url";
import { hashPassword } from "../dist/modules/auth/auth.service.js";
import { ReminderClock } from "../dist/modules/notifications/notification.module.js";
import { api, fixture, headers, password } from "./support.mjs";

const port = Number(process.env.PLAYWRIGHT_CONNECTED_PORT ?? 4181);
const origin = "http://127.0.0.1:" + port;
process.env.FRONTEND_DIST = fileURLToPath(
  new URL("../../frontend/dist", import.meta.url),
);
const system = await fixture(origin);
const clock = system.app.get(ReminderClock);
clock.now = () => {
  const now = new Date();
  now.setUTCHours(10, 0, 0, 0);
  return now;
};

let stopping;
function stop() {
  stopping ??= system.stop().finally(() => {
    if (process.connected) process.disconnect();
  });
  return stopping;
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
process.once("disconnect", stop);
process.on("message", (message) => {
  if (message === "stop") void stop();
});
try {
  const passwordHash = await hashPassword(password);
  await system.database.collection("users").insertOne({
    email: "connected-admin@example.test",
    role: "admin",
    status: "active",
    passwordHash,
  });
  const login = await system.http
    .post(api + "/auth/login")
    .send({ email: "connected-admin@example.test", password })
    .expect(200);
  const auth = headers(login.body.accessToken);
  await system.http
    .post(api + "/admin/branches")
    .set(auth)
    .send({
      slug: "fixture-branch",
      nameAr: "فرع الاختبار",
      nameEn: "Fixture branch",
      coordinateStatus: "verified",
      coordinateSource: "Isolated browser fixture",
      coordinates: { latitude: 0, longitude: 0 },
    })
    .expect(201);
  await system.http
    .post(api + "/admin/branches")
    .set(auth)
    .send({
      slug: "pending-branch",
      nameAr: "فرع قيد التحقق",
      nameEn: "Pending branch",
    })
    .expect(201);
  for (const [slug, nameAr, nameEn, category, priceMinorUnits] of [
    ["cappuccino", "كابتشينو", "Cappuccino", "drink", 1200],
    ["chocolate-chunk", "كوكي شوكولاتة", "Chocolate chunk", "cookie", 700],
    [
      "white-choc-biscoff",
      "كوكي لوتس",
      "White chocolate Biscoff",
      "cookie",
      750,
    ],
  ]) {
    await system.http
      .post(api + "/admin/products")
      .set(auth)
      .send({ slug, nameAr, nameEn, category, priceMinorUnits })
      .expect(201);
  }
  await system.http
    .post(api + "/admin/staff")
    .set(auth)
    .send({
      email: "connected-staff@example.test",
      password,
      displayName: "Fixture cashier",
      branches: ["fixture-branch"],
      canAdjust: true,
    })
    .expect(201);
  await system.app.listen(port, "127.0.0.1");
  process.send?.("ready");
} catch (error) {
  await stop();
  throw error;
}
