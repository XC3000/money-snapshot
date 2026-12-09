import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Paisa — Money Snapshot",
    short_name: "Paisa",
    description:
      "Track spending, budgets and accounts in rupees with a colourful, calm money snapshot.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#f9fafc",
    theme_color: "#4f49df",
    share_target: {
      action: "/import",
      // POST keeps shared bank SMS out of URLs; public/sw.js handles it.
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
      },
    },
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
