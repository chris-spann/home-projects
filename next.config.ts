import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // The list is "Tasks" in the UI; let /tasks URLs work too.
  async redirects() {
    return [
      { source: "/tasks", destination: "/", permanent: false },
      { source: "/tasks/:id", destination: "/issues/:id", permanent: false },
    ];
  },
};

export default nextConfig;
