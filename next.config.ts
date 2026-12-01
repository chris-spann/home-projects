import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // Projects is the home page now; keep old /projects links (and bookmarks) working.
  async redirects() {
    return [
      { source: "/projects", destination: "/", permanent: false },
      { source: "/tasks/:id", destination: "/issues/:id", permanent: false },
    ];
  },
};

export default nextConfig;
