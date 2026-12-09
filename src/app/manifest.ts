import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Distributor Sales",
    short_name: "Sales",
    start_url: "/sales",
    display: "standalone",
    background_color: "#f4f6f8",
    theme_color: "#14213d",
  };
}
