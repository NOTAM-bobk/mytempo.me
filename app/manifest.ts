import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Splitline — Training dashboard",
    short_name: "Splitline",
    description:
      "A fast, phone-first training dashboard for intervals.icu. See your calendar, activities, fitness, wellness, and tools in one place.",
    start_url: "/calendar",
    scope: "/",
    display: "standalone",
    background_color: "#eef4f1",
    theme_color: "#051317",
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
