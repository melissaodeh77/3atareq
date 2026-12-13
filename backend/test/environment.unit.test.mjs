import { expect, test } from "@jest/globals";
import { randomBytes } from "node:crypto";
import { validateEnvironment } from "../dist/config/environment.js";

function environment() {
  return {
    NODE_ENV: "test",
    MONGODB_URI: "mongodb://127.0.0.1:27017",
    MONGODB_DB_NAME: "atareeq_test_123abc",
    JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
    JWT_REFRESH_SECRET: randomBytes(32).toString("hex"),
    QR_TOKEN_PEPPER: randomBytes(32).toString("hex"),
    CORS_ALLOWED_ORIGINS: "http://localhost:5173",
  };
}

test("isolated valid test configuration receives security defaults", () => {
  expect(validateEnvironment(environment())).toMatchObject({
    mode: "test",
    accessSeconds: 900,
    refreshSeconds: 604800,
    database: "atareeq_test_123abc",
    origins: ["http://localhost:5173"],
  });
});

test.each([
  ["MONGODB_URI", ""],
  ["MONGODB_URI", "mongodb+srv://<example>"],
  ["MONGODB_DB_NAME", "atareeq_dev"],
  ["JWT_ACCESS_SECRET", "x".repeat(64)],
  ["CORS_ALLOWED_ORIGINS", "*"],
  ["CORS_ALLOWED_ORIGINS", "http://localhost:5173/extra"],
  ["BUSINESS_TIMEZONE", "UTC"],
  ["JWT_ACCESS_TTL", "100000"],
  ["PORT", "0"],
])("rejects unsafe or malformed configuration for %s", (key, value) => {
  expect(() => validateEnvironment({ ...environment(), [key]: value })).toThrow(
    key,
  );
});
