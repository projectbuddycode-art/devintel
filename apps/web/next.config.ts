import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@devintel/types",
    "@devintel/database",
    "@devintel/prd",
    "@devintel/github",
    "@devintel/health",
    "@devintel/alignment",
    "@devintel/ai",
    "@devintel/copilot",
  ],
  serverExternalPackages: ["pdf-parse", "mammoth"],
  cacheComponents: true,
  // Explicitly off: enabling this attaches client-only Link onMouseEnter
  // handlers and hydrates with a mismatch overlay on login and marketing.
  partialPrefetching: false,
  async redirects() {
    return [
      {
        source: "/projects/:projectId/insights",
        destination: "/projects/:projectId/intelligence",
        permanent: false,
      },
      {
        source: "/projects/:projectId/activity",
        destination: "/projects/:projectId/tracking",
        permanent: false,
      },
    ];
  },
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
