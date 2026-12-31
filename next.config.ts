import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permite que los celulares en el Wi-Fi local carguen los recursos de desarrollo con `npm run dev`.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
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
