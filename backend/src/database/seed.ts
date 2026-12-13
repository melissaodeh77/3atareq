import "reflect-metadata";
import { createHash } from "node:crypto";
import { isEmail } from "class-validator";
import { createConnection, Types, type Connection } from "mongoose";
import { branches, catalog } from "@atareeq/shared-domain/purchases/catalog";
import { day, policy } from "@atareeq/shared-domain/recommendations/engine";
import { validateEnvironment } from "../config/environment.js";
import { hashPassword, normalizeEmail } from "../modules/auth/auth.service.js";
import { transaction } from "./transaction.js";

const idFor = (key: string) =>
  new Types.ObjectId(
    createHash("sha256").update(key).digest("hex").slice(0, 24),
  );
const datasetPattern = /^[a-z][a-z0-9-]{2,24}$/;
type SeedRow = { _id: Types.ObjectId } & Record<string, unknown>;

export async function seedCatalog(db: Connection) {
  const products = catalog.map((product) => ({
    updateOne: {
      filter: { slug: product.id },
      update: {
        $setOnInsert: {
          slug: product.id,
          nameAr: product.name.ar,
          nameEn: product.name.en,
          category: product.category,
          priceMinorUnits: product.price,
          currency: "ILS",
          designation: "illustrative",
          active: true,
          imagePath: product.image ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      upsert: true,
    },
  }));
  const sites = Object.entries(branches).map(([slug, branch]) => ({
    updateOne: {
      filter: { slug },
      update: {
        $setOnInsert: {
          slug,
          nameAr: branch.name.ar,
          nameEn: branch.name.en,
          active: true,
          coordinateStatus: "unverified",
          coordinateSource: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      upsert: true,
    },
  }));
  await db.collection("products").bulkWrite(products);
  await db.collection("branches").bulkWrite(sites);
}

async function account(db: Connection, role: "admin" | "staff") {
  const prefix = role === "admin" ? "BOOTSTRAP_ADMIN_" : "SEED_STAFF_";
  const email = normalizeEmail(process.env[prefix + "EMAIL"] ?? "");
  const password = process.env[prefix + "PASSWORD"] ?? "";
  if (!isEmail(email) || password.length < 16 || password.length > 128)
    throw new Error(
      "Set the dedicated account email and a password of at least 16 characters.",
    );
  const users = db.collection("users");
  const existing = await users.findOne({ email }, { projection: { role: 1 } });
  if (existing) {
    if (existing.role !== role)
      throw new Error("That email is in use by a different account role.");
    return;
  }
  if (
    role === "staff" &&
    !(await db
      .collection("branches")
      .findOne({ slug: "academy", active: true }))
  )
    throw new Error(
      "Seed the active demonstration catalog before creating a cashier.",
    );
  const now = new Date();
  await users.insertOne({
    email,
    role,
    status: "active",
    emailVerifiedAt: null,
    passwordHash: await hashPassword(password),
    ...(role === "staff"
      ? {
          staff: {
            displayName: "Demo cashier",
            branches: ["academy"],
            canAdjust: true,
          },
        }
      : {}),
    createdAt: now,
    updatedAt: now,
  });
}

export async function seedSynthetic(
  db: Connection,
  dataset: string,
  count: number,
  reference: string,
  password: string,
) {
  if (
    !datasetPattern.test(dataset) ||
    !Number.isInteger(count) ||
    count < 4 ||
    count > 400 ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(reference) ||
    !Number.isFinite(Date.parse(reference)) ||
    Date.parse(reference) > Date.now() ||
    password.length < 16 ||
    password.length > 128
  )
    throw new Error("Invalid synthetic seed parameters.");
  const passwordHash = await hashPassword(password);
  const now = new Date(reference);
  const cappuccino = catalog.find(({ id }) => id === "cappuccino");
  const cookie = catalog.find(({ id }) => id === "chocolate-chunk");
  if (!cappuccino || !cookie) throw new Error("Expected the baseline catalog.");
  const users: SeedRow[] = [];
  const profiles: SeedRow[] = [];
  const purchases: SeedRow[] = [];
  const recommendations: SeedRow[] = [];
  const events: SeedRow[] = [];
  const feedback: SeedRow[] = [];
  for (let index = 0; index < count; index++) {
    const stem = dataset + "-" + index;
    const userId = idFor(stem + "-user");
    const profileId = idFor(stem + "-profile");
    const started = new Date(now.getTime() - 60 * day);
    const nickname = ["Nour", "Mira", "Karim", "Leila", "Rami", "Sara"][
      index % 6
    ];
    users.push({
      _id: userId,
      email: "demo." + stem + "@example.test",
      passwordHash,
      role: "customer",
      status: "active",
      emailVerifiedAt: null,
      dataset,
      createdAt: started,
      updatedAt: started,
    });
    profiles.push({
      _id: profileId,
      userId,
      nickname,
      language: "en",
      favoriteDrink: "cappuccino",
      favoriteCookie: null,
      favoriteSource: null,
      entrySource: null,
      cookieExperience: null,
      recommendations: index % 7 !== 6,
      promotions: false,
      locationReminders: false,
      preferencesUpdatedAt: started,
      completedAt: started,
      revision: 0,
      dataset,
      createdAt: started,
      updatedAt: started,
    });
    const visits = [5, 14, 15, 8][index] ?? 6 + (index % 7);
    for (let visit = 0; visit < visits; visit++) {
      const purchasedAt = new Date(
        now.getTime() - (30 - visit) * day + (index % 24) * 3600000,
      );
      const scope = stem + "-" + visit;
      const purchaseId = idFor(scope + "-purchase");
      const cookieIncluded = index > 2 && index % 4 !== 0 && visit >= 4;
      const lines = cookieIncluded ? [cappuccino, cookie] : [cappuccino];
      const total = lines.reduce((sum, product) => sum + product.price, 0);
      purchases.push({
        _id: purchaseId,
        reference: "synthetic-" + scope,
        customerId: profileId,
        branchId: "academy",
        branchNameAr: branches.academy.name.ar,
        branchNameEn: branches.academy.name.en,
        items: lines.map((product) => ({
          productId: product.id,
          nameAr: product.name.ar,
          nameEn: product.name.en,
          category: product.category,
          quantity: 1,
          unitPriceMinorUnits: product.price,
          lineTotalMinorUnits: product.price,
        })),
        subtotalMinorUnits: total,
        discountMinorUnits: 0,
        totalMinorUnits: total,
        currency: "ILS",
        status:
          visit === visits - 1 && index > 3 && index % 13 === 0
            ? "refunded"
            : "completed",
        verificationStatus: "verified",
        source: "synthetic",
        dataset,
        purchasedAt,
        createdAt: purchasedAt,
        updatedAt: purchasedAt,
      });
      if (cookieIncluded && visit === 4) {
        const recId = "seed-" + scope;
        const generatedAt = new Date(purchasedAt.getTime() - 3600000);
        recommendations.push({
          _id: idFor(scope + "-rec"),
          customerId: profileId,
          id: recId,
          type: "first-recorded-cookie-trial",
          cookie: cookie.id,
          drink: cappuccino.id,
          priority: 50,
          score: 12,
          source: "observed",
          segment: "coffee-only",
          reasons: [
            "NO_RECORDED_COOKIE_PURCHASE",
            "COMPATIBLE_PRODUCT_PAIRING",
          ],
          version: 1,
          generatedAt,
          expiresAt: new Date(generatedAt.getTime() + policy.validity),
          supersededAt: purchasedAt,
          primary: false,
          attributionWindow: policy.attributionWindow,
          evidence: {
            eligibleReceipts: 4,
            drinkReceipts: 4,
            cookieReceipts: 0,
            validRatings: 0,
          },
          createdAt: generatedAt,
          updatedAt: purchasedAt,
        });
        events.push({
          _id: idFor(scope + "-event"),
          customerId: profileId,
          id: recId + "-click",
          key: recId + "-click",
          recommendationId: recId,
          type: "clicked",
          surface: "home",
          at: new Date(generatedAt.getTime() + 60000),
        });
        const ratedAt = new Date(purchasedAt.getTime() + 7200000);
        feedback.push({
          _id: idFor(scope + "-feedback"),
          customerId: profileId,
          purchaseId,
          productId: cookie.id,
          rating: (index % 5) + 1,
          reasons: [],
          comment: "",
          createdAt: ratedAt,
          updatedAt: ratedAt,
        });
      }
    }
  }
  await transaction(db, async (session) => {
    for (const [name, rows] of [
      ["users", users],
      ["customer_profiles", profiles],
      ["purchases", purchases],
      ["recommendations", recommendations],
      ["recommendation_events", events],
      ["feedback", feedback],
    ] as const) {
      if (rows.length)
        await db.collection(name).bulkWrite(
          rows.map(({ _id, ...value }) => ({
            updateOne: {
              filter: { _id },
              update: { $setOnInsert: value },
              upsert: true,
            },
          })),
          { session },
        );
    }
  });
  return {
    customers: users.length,
    transactions: purchases.length,
    recommendationEvents: events.length,
    feedback: feedback.length,
  };
}

export async function resetSynthetic(db: Connection, dataset: string) {
  if (!datasetPattern.test(dataset))
    throw new Error("Invalid synthetic dataset identifier.");
  await transaction(db, async (session) => {
    const profiles = await db
      .collection("customer_profiles")
      .find({ dataset }, { session, projection: { _id: 1, userId: 1 } })
      .toArray();
    const customerIds = profiles.map(({ _id }) => _id);
    const userIds = profiles.map(({ userId }) => userId);
    if (
      await db
        .collection("purchases")
        .findOne(
          { customerId: { $in: customerIds }, dataset: { $ne: dataset } },
          { session },
        )
    )
      throw new Error(
        "The dataset contains platform staff receipts. Reset was stopped to preserve transaction history.",
      );
    for (const name of [
      "recommendations",
      "recommendation_events",
      "purchase_attributions",
      "offers",
      "feedback",
      "feedback_prompt_states",
      "certificates",
      "purchase_tokens",
    ]) {
      await db
        .collection(name)
        .deleteMany({ customerId: { $in: customerIds } }, { session });
    }
    await db
      .collection("purchases")
      .deleteMany({ dataset, source: "synthetic" }, { session });
    await db
      .collection("refresh_sessions")
      .deleteMany({ userId: { $in: userIds } }, { session });
    await db
      .collection("customer_profiles")
      .deleteMany({ dataset, _id: { $in: customerIds } }, { session });
    await db
      .collection("users")
      .deleteMany({ dataset, _id: { $in: userIds } }, { session });
  });
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("/database/seed.js")) {
  let db;
  try {
    const config = validateEnvironment(process.env);
    const [action, dataset, value, reference] = process.argv.slice(2);
    if (
      config.mode === "production" ||
      !/^atareeq_(?:dev(?:_[a-z0-9]+)?|test_[a-z0-9]+)$/.test(config.database)
    )
      throw new Error(
        "Seed commands only support explicitly named development and test databases.",
      );
    db = await createConnection(config.mongoUri, {
      dbName: config.database,
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 6000,
    }).asPromise();
    if (action === "catalog") await seedCatalog(db);
    else if (action === "admin" || action === "staff")
      await account(db, action);
    else if (action === "synthetic" && dataset && value && reference)
      console.log(
        JSON.stringify(
          await seedSynthetic(
            db,
            dataset,
            Number(value),
            reference,
            process.env.SEED_SYNTHETIC_PASSWORD ?? "",
          ),
        ),
      );
    else if (action === "reset-synthetic" && dataset && value === "--confirm")
      await resetSynthetic(db, dataset);
    else
      throw new Error(
        "Choose catalog, admin, staff, synthetic or reset-synthetic with its required arguments.",
      );
    console.log("Development database setup is complete.");
  } catch (error) {
    const safe = error instanceof Error && error.constructor === Error;
    console.error(
      safe
        ? error.message
        : "Database operation failed. Check setup and permissions.",
    );
    process.exitCode = 1;
  } finally {
    await db?.close();
  }
}
