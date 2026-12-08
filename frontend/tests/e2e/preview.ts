import { fileURLToPath } from "node:url";
import type { FullConfig } from "@playwright/test";
import { preview } from "vite";

export default async function startProductionPreview(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("Playwright requires a production preview URL");
  const { hostname, port } = new URL(baseURL);
  const server = await preview({
    configFile: false,
    root: fileURLToPath(new URL("../../", import.meta.url)),
    preview: { host: hostname, port: Number(port), strictPort: true },
  });
  return () => server.close();
}
