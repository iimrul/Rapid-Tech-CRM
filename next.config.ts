import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The browser tests run their own dev server; a separate build folder lets
  // it run alongside the normal one.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  cacheComponents: true,
  partialPrefetching: true,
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
