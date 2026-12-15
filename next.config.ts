import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sharp + pg run only on the server
  serverExternalPackages: ["sharp", "pg"],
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
