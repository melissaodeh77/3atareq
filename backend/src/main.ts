import { createApplication } from "./application.js";

try {
  const { app, env } = await createApplication();
  app.enableShutdownHooks();
  await app.listen(env.port, env.host);
  if (env.logLevel === "info")
    console.log(JSON.stringify({ event: "server_listening", port: env.port }));
} catch (error) {
  const message =
    error instanceof Error &&
    error.message.startsWith("Invalid environment variable ")
      ? error.message
      : "The backend could not start. Check MongoDB access and the listen configuration.";
  console.error(JSON.stringify({ event: "startup_failed", message }));
  process.exitCode = 1;
}
