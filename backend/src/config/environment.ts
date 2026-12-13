import { Global, Module } from "@nestjs/common";

export type Environment = {
  mode: "development" | "test" | "production";
  port: number;
  host: string;
  mongoUri: string;
  database: string;
  accessSecret: string;
  refreshSecret: string;
  qrPepper: string;
  accessSeconds: number;
  refreshSeconds: number;
  origins: string[];
  cookieSecure: boolean;
  swagger: boolean;
  logLevel: "silent" | "error" | "info";
};

export const ENVIRONMENT = Symbol("Environment");

export function validateEnvironment(env: NodeJS.ProcessEnv): Environment {
  const invalid = (name: string): never => {
    throw new Error("Invalid environment variable " + name);
  };
  const mode = env.NODE_ENV ?? "development";
  if (mode !== "development" && mode !== "test" && mode !== "production")
    return invalid("NODE_ENV");
  const integer = (
    name: string,
    fallback: number,
    min: number,
    max: number,
  ) => {
    const raw = env[name] ?? String(fallback);
    const value = Number(raw);
    return /^\d+$/.test(raw) &&
      Number.isSafeInteger(value) &&
      value >= min &&
      value <= max
      ? value
      : invalid(name);
  };
  const bool = (name: string, fallback: boolean) => {
    const value = env[name] ?? String(fallback);
    if (value !== "true" && value !== "false") return invalid(name);
    return value === "true";
  };
  const secret = (name: string) => {
    const value = env[name];
    if (
      !value ||
      value.trim() !== value ||
      value.length < 32 ||
      /^(replace|placeholder|please|change|your|example)/i.test(value) ||
      new Set(value).size < 12
    )
      return invalid(name);
    return value;
  };

  const mongoUri = env.MONGODB_URI ?? "";
  if (!/^mongodb(?:\+srv)?:\/\/\S+$/.test(mongoUri) || /[<>]/.test(mongoUri))
    return invalid("MONGODB_URI");
  const database = env.MONGODB_DB_NAME ?? "";
  if (
    !/^[a-z][a-z0-9_]{2,54}$/.test(database) ||
    ["admin", "local", "config"].includes(database) ||
    (mode === "test" && !/^atareeq_test_[a-z0-9]+$/.test(database)) ||
    (mode === "production" && /_(?:test|dev)(?:_|$)/.test(database))
  )
    return invalid("MONGODB_DB_NAME");

  const origins = [
    ...new Set(
      (env.CORS_ALLOWED_ORIGINS ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  if (!origins.length) return invalid("CORS_ALLOWED_ORIGINS");
  for (const origin of origins) {
    const url = URL.canParse(origin) ? new URL(origin) : null;
    if (
      !url ||
      url.origin !== origin ||
      (mode === "production"
        ? url.protocol !== "https:"
        : !["http:", "https:"].includes(url.protocol))
    )
      return invalid("CORS_ALLOWED_ORIGINS");
  }
  if ((env.BUSINESS_TIMEZONE ?? "Asia/Hebron") !== "Asia/Hebron")
    return invalid("BUSINESS_TIMEZONE");

  const accessSecret = secret("JWT_ACCESS_SECRET");
  const refreshSecret = secret("JWT_REFRESH_SECRET");
  const qrPepper = secret("QR_TOKEN_PEPPER");
  if (new Set([accessSecret, refreshSecret, qrPepper]).size !== 3)
    return invalid("secret separation");

  const cookieSecure = bool("COOKIE_SECURE", mode === "production");
  const swagger = bool("SWAGGER_ENABLED", mode !== "production");
  if (mode === "production" && !cookieSecure) return invalid("COOKIE_SECURE");
  if (mode === "production" && swagger) return invalid("SWAGGER_ENABLED");
  const logLevel = env.LOG_LEVEL ?? "info";
  if (logLevel !== "silent" && logLevel !== "error" && logLevel !== "info")
    return invalid("LOG_LEVEL");
  return {
    mode,
    port: integer("PORT", 3000, 1, 65535),
    host: env.HOST ?? "127.0.0.1",
    mongoUri,
    database,
    accessSecret,
    refreshSecret,
    qrPepper,
    accessSeconds: integer("JWT_ACCESS_TTL", 900, 30, 3600),
    refreshSeconds: integer("JWT_REFRESH_TTL", 604800, 60, 2592000),
    origins,
    cookieSecure,
    swagger,
    logLevel,
  };
}

@Global()
@Module({
  providers: [
    {
      provide: ENVIRONMENT,
      useFactory: () => validateEnvironment(process.env),
    },
  ],
  exports: [ENVIRONMENT],
})
export class EnvironmentModule {}
