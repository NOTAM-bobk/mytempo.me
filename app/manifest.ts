import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "zone2.fyi — Training dashboard",
    short_name: "zone2.fyi",
    description:
      "zone2.fyi is a clean, data-heavy training dashboard for intervals.icu and Garmin Connect. See your calendar, activities, fitness, and recovery in one place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#eff0ec",
    theme_color: "#081316",
    categories: ["health", "fitness", "sports"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
