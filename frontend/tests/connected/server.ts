import { fork } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export default async function startConnectedFixture() {
  const script = fileURLToPath(
    new URL("../../../backend/test/start-connected.mjs", import.meta.url),
  );
  const child = fork(script, [], {
    stdio: ["ignore", "inherit", "inherit", "ipc"],
    windowsHide: true,
  });
  const exited = new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
    child.once("error", () => resolve());
  });
  const ready = new Promise<void>((resolve) => {
    child.on("message", (message) => {
      if (message === "ready") resolve();
    });
  });
  async function stop() {
    if (child.connected) child.send("stop");
    await Promise.race([exited, delay(15_000, undefined, { ref: false })]);
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      child.kill();
      await exited;
    }
  }
  try {
    await Promise.race([
      ready,
      exited.then(() => {
        throw new Error(
          "The isolated connected fixture stopped during startup",
        );
      }),
      delay(180_000, undefined, { ref: false }).then(() => {
        throw new Error("The isolated connected fixture did not become ready");
      }),
    ]);
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}
