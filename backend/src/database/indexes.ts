import "reflect-metadata";
import { createConnection } from "mongoose";
import { validateEnvironment } from "../config/environment.js";
import { authModels } from "../modules/auth/auth.models.js";

import { auditModels } from "../modules/audit/audit.module.js";
import { catalogModels } from "../modules/catalog/catalog.models.js";
import { purchaseModels } from "../modules/purchases/purchase.models.js";

import { configurationModels } from "../modules/engagement/configuration.module.js";
import { engagementModels } from "../modules/engagement/engagement.models.js";
import { notificationModels } from "../modules/notifications/notification.models.js";

export const collections = [
  ...authModels,
  ...auditModels,
  ...catalogModels,
  ...purchaseModels,
  ...configurationModels,
  ...engagementModels,
  ...notificationModels,
];

export async function createIndexes(uri: string, database: string) {
  const db = await createConnection(uri, {
    dbName: database,
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 6000,
  }).asPromise();
  try {
    for (const { name, schema } of collections) {
      const model = db.model(name, schema);
      await model.createCollection();
      await model.createIndexes();
    }
  } finally {
    await db.close();
  }
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("/database/indexes.js")) {
  try {
    const env = validateEnvironment(process.env);
    await createIndexes(env.mongoUri, env.database);
    console.log("Database collections and additive indexes verified.");
  } catch {
    console.error(
      "Index setup failed. Check the configured database, permissions and index conflicts.",
    );
    process.exitCode = 1;
  }
}
