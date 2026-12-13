import { writeFile } from "node:fs/promises";
import { createApplication, createOpenApi } from "./application.js";

try {
  const { app } = await createApplication();
  try {
    const output = new URL("../../docs/openapi.json", import.meta.url);
    await writeFile(output, JSON.stringify(createOpenApi(app), null, 2) + "\n");
    console.log("OpenAPI exported to docs/openapi.json.");
  } finally {
    await app.close();
  }
} catch {
  console.error(
    "OpenAPI export failed. Check server configuration and database connectivity.",
  );
  process.exitCode = 1;
}
