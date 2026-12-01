import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // Projects is the home page now; keep old /projects links (and bookmarks) working.
  async redirects() {
    return [
      { source: "/projects", destination: "/", permanent: false },
      // Task pages moved from /issues/… to /tasks/…
      { source: "/issues/:path*", destination: "/tasks/:path*", permanent: false },
    ];
  },
};

export default nextConfig;
