import { fileURLToPath, URL } from "node:url";
import { createServer } from "vite";

const server = await createServer({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  cacheDir: fileURLToPath(
    new URL("../../node_modules/.vite-phase3-test", import.meta.url),
  ),
  server: { host: "127.0.0.1", port: 4174, strictPort: true, watch: null },
});
await server.listen();
