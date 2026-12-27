import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @zama-fhe/sdk ships ESM with a module Web Worker (./encrypt.worker.js via new URL(..., import.meta.url))
  // and WASM assets resolved relative to the worker. Keep it out of the server bundle; the browser bundle
  // loads it only through dynamic imports inside client components.
  serverExternalPackages: ["@zama-fhe/sdk", "@fhevm/sdk"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
