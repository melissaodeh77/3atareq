import "reflect-metadata";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, getSchemaPath, SwaggerModule } from "@nestjs/swagger";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import { join, resolve } from "node:path";
import { AppModule } from "./app.module.js";
import { ENVIRONMENT, type Environment } from "./config/environment.js";
import {
  ApiError,
  ApiErrorDto,
  ApiExceptionFilter,
  type ApiRequest,
} from "./common/http.js";

export function createOpenApi(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle("A Tareeq With You API")
    .setDescription(
      "Customer, staff and admin operations. Refresh uses an HttpOnly cookie scoped to /api/v1/auth.",
    )
    .setVersion("1.0")
    .addBearerAuth({ type: "http", scheme: "bearer", bearerFormat: "JWT" })
    .build();
  const spec = SwaggerModule.createDocument(app, config, {
    extraModels: [ApiErrorDto],
  });
  for (const item of Object.values(spec.paths)) {
    for (const verb of ["get", "post", "patch", "put", "delete"] as const) {
      const operation = item?.[verb];
      if (operation) {
        operation.responses.default = {
          description: "Structured API error",
          content: {
            "application/json": {
              schema: { $ref: getSchemaPath(ApiErrorDto) },
            },
          },
        };
      }
    }
  }
  return spec;
}

export async function createApplication() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    logger: false,
    abortOnError: false,
  });
  const env = app.get<Environment>(ENVIRONMENT);
  const server: express.Express = app.getHttpAdapter().getInstance();
  server.disable("x-powered-by");
  server.set("query parser", "simple");
  app.setGlobalPrefix("api/v1");
  app.use((request: ApiRequest, response: Response, next: NextFunction) => {
    request.requestId = randomUUID();
    response.setHeader("x-request-id", request.requestId);
    const started = performance.now();
    response.on("finish", () => {
      const status = response.statusCode;
      if (
        env.logLevel === "info" ||
        (env.logLevel === "error" && status >= 500)
      )
        console.log(
          JSON.stringify({
            event: "http",
            requestId: request.requestId,
            method: request.method,
            status,
            elapsedMs: Math.round(performance.now() - started),
          }),
        );
    });
    next();
  });
  const headers = helmet(
    env.mode === "production"
      ? {}
      : {
          strictTransportSecurity: false,
          contentSecurityPolicy: {
            directives: { upgradeInsecureRequests: null },
          },
        },
  );
  const docsHeaders = helmet({
    strictTransportSecurity: false,
    contentSecurityPolicy: {
      directives: { scriptSrc: ["'self'"], upgradeInsecureRequests: null },
    },
  });
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader(
      "Permissions-Policy",
      "geolocation=(self), camera=(self), microphone=()",
    );
    if (request.path.startsWith("/api/"))
      response.setHeader("Cache-Control", "no-store");
    const handler =
      env.swagger && /^\/api\/docs(?:\/|$)/.test(request.path)
        ? docsHeaders
        : headers;
    handler(request, response, next);
  });
  app.use((request: ApiRequest, response: Response, next: NextFunction) => {
    const origin = request.get("origin");
    if (origin && !env.origins.includes(origin)) {
      response.status(403).json({
        statusCode: 403,
        code: "ORIGIN_FORBIDDEN",
        message: "Cross-origin access is unavailable",
        requestId: request.requestId,
      });
      return;
    }
    next();
  });
  app.enableCors({
    origin: env.origins,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    exposedHeaders: ["X-Request-Id"],
  });
  app.use(express.json({ limit: "64kb", strict: true, inflate: false }));
  app.use(
    (
      error: { status?: number },
      request: ApiRequest,
      response: Response,
      next: NextFunction,
    ) => {
      if (response.headersSent) {
        next(error);
        return;
      }
      const status =
        error.status === 413 || error.status === 415 ? error.status : 400;
      response.status(status).json({
        statusCode: status,
        code:
          status === 413
            ? "PAYLOAD_TOO_LARGE"
            : status === 415
              ? "UNSUPPORTED_MEDIA_TYPE"
              : "MALFORMED_JSON",
        message: "The request body could not be accepted",
        requestId: request.requestId,
      });
    },
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      validationError: { value: false, target: false },
      exceptionFactory: (errors) =>
        new ApiError(
          400,
          "VALIDATION_ERROR",
          "The request contains invalid values",
          errors
            .slice(0, 16)
            .map(({ property }) =>
              /^[A-Za-z][\w-]{0,50}$/.test(property) ? property : "field",
            ),
        ),
    }),
  );
  if (env.swagger)
    SwaggerModule.setup("api/docs", app, () => createOpenApi(app), {
      jsonDocumentUrl: "/api/docs-json",
      swaggerOptions: {
        persistAuthorization: false,
        supportedSubmitMethods: ["get", "post", "patch", "delete"],
      },
    });
  const frontendDirectory = process.env.FRONTEND_DIST;
  if (frontendDirectory) {
    const directory = resolve(frontendDirectory);
    const index = join(directory, "index.html");
    await access(index);
    const serve = express.static(directory, {
      index: false,
      redirect: false,
      setHeaders(response, filename) {
        response.setHeader(
          "Cache-Control",
          /^assets[\\/]/.test(filename.slice(directory.length + 1)) &&
            /-[a-zA-Z0-9_-]{8,}\.[a-z0-9]+$/i.test(filename)
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        );
      },
    });
    app.use((request: Request, response: Response, next: NextFunction) => {
      if (
        (request.method !== "GET" && request.method !== "HEAD") ||
        /^\/api(?:\/|$)/i.test(request.path)
      )
        return next();
      return serve(request, response, (error?: unknown) => {
        if (error) return next(error);
        if (/\.[a-z0-9]+$/i.test(request.path) || !request.accepts("html"))
          return next();
        response.setHeader("Cache-Control", "no-store");
        return response.sendFile(index, { cacheControl: false }, (issue) => {
          if (issue) next(issue);
        });
      });
    });
  }
  return { app, env };
}
