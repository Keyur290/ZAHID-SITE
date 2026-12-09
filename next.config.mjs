/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep the development server's manifests separate from production builds.
  // This prevents a build run from replacing files while `next dev` is serving them.
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
};
export default nextConfig;
