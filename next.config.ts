import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The browser tests run their own dev server; a separate build folder lets
  // it run alongside the normal one.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  cacheComponents: true,
  partialPrefetching: true,
  // Next.js shows a round badge while developing. Bottom-left would sit on top
  // of the menu's collapse button, so it goes in the opposite corner.
  devIndicators: { position: "bottom-right" },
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
