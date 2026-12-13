// next.config.ts
/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true, 
  },
  // Load from node_modules at runtime: bundling breaks pdf-parse's native canvas dependency and PDF worker.
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas"],
  experimental: {
    // Contract uploads go through a server action (lib/contractExtraction.ts); the default limit is 1 MB.
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default nextConfig;