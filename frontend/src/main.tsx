import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-700.css";
import "@fontsource-variable/inter/wght.css";
import "./styles/index.css";
import "./features/entry/entry.css";
import { LanguageProvider } from "./i18n/LanguageProvider";

const queryClient = new QueryClient();
const root = document.getElementById("root");
if (!root) throw new Error("Root element is missing");

async function start(element: HTMLElement) {
  let application;
  if (
    import.meta.env.MODE === "production" ||
    import.meta.env.MODE === "connected"
  ) {
    const { ConnectedApp } = await import("./connected/router");
    application = <ConnectedApp />;
  } else {
    const { router } = await import("./app/router");
    application = (
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );
  }
  createRoot(element).render(
    <StrictMode>
      <LanguageProvider>{application}</LanguageProvider>
    </StrictMode>,
  );
}

void start(root);
