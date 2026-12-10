// next.config.ts
/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true, 
  },
  experimental: {
    // Contract uploads go through a server action (lib/contractExtraction.ts); the default limit is 1 MB.
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default nextConfig;