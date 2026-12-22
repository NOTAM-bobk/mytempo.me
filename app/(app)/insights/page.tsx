import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Fitness & wellness",
};

/** Recovery now lives on the Fitness & wellness page. Keep old links working. */
export default function InsightsPage() {
  redirect("/fitness");
}
