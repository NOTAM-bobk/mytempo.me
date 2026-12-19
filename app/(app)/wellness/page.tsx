import { redirect } from "next/navigation";

// Wellness now lives on the combined Fitness & wellness page. Keep this route
// so old bookmarks and links still land in the right place.
export default function WellnessPage() {
  redirect("/fitness");
}
