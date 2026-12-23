import type { NextConfig } from "next";

const isLocalDev = process.env.NODE_ENV === "development" && !process.env.VERCEL;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["three"],
  async rewrites() {
    if (!isLocalDev) return [];
    const apiBase = process.env.SAFEROUTE_API_URL || "http://127.0.0.1:8000";
    return [
      {
        source: "/api/:path*",
        destination: `${apiBase}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
