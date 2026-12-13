import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The browser checks run their own dev server in a separate folder (see playwright.config.ts),
  // so they never reuse a dev server that has the Google Sheet settings.
  distDir: process.env.ORDER_DESK_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
