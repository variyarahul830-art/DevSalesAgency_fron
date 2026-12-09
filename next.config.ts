import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the dev server serve JS/RSC assets when opened through a Cloudflare quick tunnel.
  allowedDevOrigins: ["*.trycloudflare.com"],
  // Standalone output: a self-contained server.js + traced node_modules, so the Oracle VM
  // doesn't need npm or a full node_modules install to run the production build.
  output: "standalone",
};

export default nextConfig;
