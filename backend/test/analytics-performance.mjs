import { ObjectId } from "mongodb";
import { hashPassword } from "../dist/modules/auth/auth.service.js";
import { api, fixture, headers, password } from "./support.mjs";

const system = await fixture();
try {
  const customerCount = 500;
  const purchaseCount = 5000;
  const today = new Date();
  await system.database.collection("users").insertOne({
    role: "admin",
    status: "active",
    email: "performance-admin@example.test",
    passwordHash: await hashPassword(password),
  });
  const customers = Array.from({ length: customerCount }, () => ({
    _id: new ObjectId(),
    userId: new ObjectId(),
    createdAt: today,
    locationReminders: false,
  }));
  await system.database.collection("customer_profiles").insertMany(customers);
  await system.database.collection("purchases").insertMany(
    Array.from({ length: purchaseCount }, (_, index) => ({
      customerId: customers[index % customerCount]._id,
      reference: "PERF-" + index,
      branchId: "timing-branch",
      source: "staff-recorded",
      status: "completed",
      verificationStatus: "verified",
      purchasedAt: new Date(+today - (index % 14) * 86_400_000),
      totalMinorUnits: index % 3 === 0 ? 1900 : 1200,
      items: [
        {
          productId: "cappuccino",
          category: "drink",
          quantity: 1,
          lineTotalMinorUnits: 1200,
        },
        ...(index % 3 === 0
          ? [
              {
                productId: "chocolate-chunk",
                category: "cookie",
                quantity: 1,
                lineTotalMinorUnits: 700,
              },
            ]
          : []),
      ],
    })),
  );
  const login = await system.http
    .post(api + "/auth/login")
    .send({ email: "performance-admin@example.test", password })
    .expect(200);
  const auth = headers(login.body.accessToken);
  const samples = [];
  let payloadBytes = 0;
  for (let sample = 0; sample < 11; sample++) {
    const start = performance.now();
    const result = await system.http.get(api + "/admin/analytics").set(auth);
    if (result.status !== 200) throw new Error(JSON.stringify(result.body));
    if (
      result.body.executive.eligibleTransactions !== purchaseCount ||
      result.body.executive.active !== customerCount
    )
      throw new Error("Performance fixture totals did not match");
    if (sample > 0) samples.push(Math.round(performance.now() - start));
    payloadBytes = Buffer.byteLength(result.text);
  }
  samples.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      customerCount,
      purchaseCount,
      samplesMs: samples,
      p50Ms: samples[Math.ceil(samples.length * 0.5) - 1],
      p95Ms: samples[Math.ceil(samples.length * 0.95) - 1],
      payloadBytes,
    }),
  );
} finally {
  await system.stop();
}
