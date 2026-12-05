import type { NextConfig } from "next";

// Static export: the prototype runs without any server, backend or database.
// trailingSlash makes every route an index.html so any static host (and
// direct refresh / deep links) works.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // Keep CPU headroom on shared dev machines.
  experimental: { cpus: 4 },
};

export default nextConfig;
