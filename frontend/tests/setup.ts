/// <reference types="vitest/jsdom" />

import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

vi.stubGlobal("scrollTo", vi.fn());
// Node supplies its own localStorage global. Tests use the browser-like JSDOM storage.
vi.stubGlobal("localStorage", jsdom.window.localStorage);
configure({ asyncUtilTimeout: 5000 });
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
