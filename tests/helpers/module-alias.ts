import path from "node:path";

// Permite a las pruebas importar módulos de `app/` que usan el alias `@/`.
const Module = require("node:module") as {
  _resolveFilename: (request: string, parent: unknown, isMain: boolean, options?: unknown) => string;
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolveFilename(request, parent, isMain, options) {
  if (typeof request === "string" && request.startsWith("@/")) {
    request = path.join(__dirname, "..", "..", request.slice(2));
  }
  return originalResolve.call(this, request, parent, isMain, options);
};