import type { MetadataRoute } from "next";

// Lets phones "Add to Home Screen" and open the app full-screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Home Projects",
    short_name: "Home Projects",
    description: "Plan and track projects around the house",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f6f3",
    theme_color: "#3a6b52",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
