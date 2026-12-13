import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { getConnectionToken } from "@nestjs/mongoose";
import request from "supertest";
import { createApplication } from "../dist/application.js";
import { createIndexes } from "../dist/database/indexes.js";

export const origin = "http://localhost:5173";
export const password = ["Integration", "password", "42"].join("-");
export const headers = (token) => ({ Authorization: "Bearer " + token });
export const api = "/api/v1";

export async function fixture(allowedOrigin = origin) {
  const replica = await MongoMemoryReplSet.create({
    binary: {
      downloadDir: fileURLToPath(
        new URL("../../artifacts/mongodb-test", import.meta.url),
      ),
    },
    instanceOpts: [{ launchTimeout: 60000 }],
    replSet: { count: 1, ip: "127.0.0.1", storageEngine: "wiredTiger" },
  });
  const random = () => randomBytes(48).toString("base64url");
  Object.assign(process.env, {
    NODE_ENV: "test",
    MONGODB_URI: replica.getUri(),
    MONGODB_DB_NAME: "atareeq_test_" + randomBytes(6).toString("hex"),
    JWT_ACCESS_SECRET: random(),
    JWT_REFRESH_SECRET: random(),
    QR_TOKEN_PEPPER: random(),
    CORS_ALLOWED_ORIGINS: allowedOrigin,
    COOKIE_SECURE: "false",
    SWAGGER_ENABLED: "true",
    LOG_LEVEL: "silent",
  });
  let app;
  try {
    await createIndexes(process.env.MONGODB_URI, process.env.MONGODB_DB_NAME);
    ({ app } = await createApplication());
    await app.init();
    const http = request(app.getHttpServer());
    const database = app.get(getConnectionToken()).db;
    return {
      app,
      http,
      database,
      async stop() {
        try {
          await app.close();
        } finally {
          await replica.stop();
        }
      },
    };
  } catch (error) {
    await app?.close();
    await replica.stop();
    throw error;
  }
}
