import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { FullConfig } from "@playwright/test";
import { preview } from "vite";

export const simulatorOrigin = "http://127.0.0.1:4174";

function startSimulatorProcess() {
  const script = fileURLToPath(
    new URL("./startSimulator.mjs", import.meta.url),
  );
  // Keep React's development runtime separate from Vite preview's production environment.
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, NODE_ENV: "development" },
    windowsHide: true,
    stdio: ["ignore", "inherit", "inherit"],
  });
  let exited = false;
  const stopped = new Promise<void>((resolve) => {
    const finish = () => {
      exited = true;
      resolve();
    };
    child.once("close", finish);
    child.once("error", finish);
  });

  async function ready() {
    for (let attempt = 0; attempt < 80 && !exited; attempt += 1) {
      try {
        const response = await fetch(simulatorOrigin, {
          signal: AbortSignal.timeout(500),
          headers: { Connection: "close" },
        });
        await response.body?.cancel();
        if (response.ok) return;
      } catch {
        // The server can refuse connections until Vite finishes starting.
      }
      await delay(250);
    }
    throw new Error("The development simulator server did not start");
  }
  async function stop() {
    if (!exited) child.kill();
    await stopped;
  }
  return { ready, stop };
}

export default async function startProductionPreview(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("Playwright requires a production preview URL");
  const { hostname, port } = new URL(baseURL);
  const server = await preview({
    configFile: false,
    root: fileURLToPath(new URL("../../", import.meta.url)),
    build: { outDir: "dist-demo" },
    preview: { host: hostname, port: Number(port), strictPort: true },
  });
  const simulator = startSimulatorProcess();
  try {
    await simulator.ready();
  } catch (error) {
    await Promise.all([simulator.stop(), server.close()]);
    throw error;
  }
  return async () => {
    await Promise.all([simulator.stop(), server.close()]);
  };
}
