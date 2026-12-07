import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: { "/api/documents/export": ["./public/fonts/dm-sans-400.ttf", "./public/fonts/dm-sans-700.ttf"] },
};
export default nextConfig;
