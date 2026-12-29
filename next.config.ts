import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prevent Next.js from climbing above the repository root on Windows.
  turbopack: {
    root: import.meta.dirname,
  },
  // Standalone output keeps the Docker runtime image small and fast (TRD section 11).
  output: "standalone",
  // Keep native Argon2id addon external so Next.js never attempts to bundle .node binaries.
  serverExternalPackages: ["@node-rs/argon2", "mongoose", "mongodb", "pino"],
  poweredByHeader: false,
  images: {
    // Images are transformed via Cloudinary URLs rather than Next.js optimizer (TRD section 10).
    unoptimized: true,
  },
};

export default nextConfig;
