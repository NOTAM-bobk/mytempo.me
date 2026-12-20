import { ApiClientError, apiJson } from "@/lib/api-client";

/** Start the read-only demo session with the viewer's local date. */
export async function startDemoSession(): Promise<void> {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  await apiJson<{ ok: true; home: string }>("/api/auth/demo", {
    method: "POST",
    body: JSON.stringify({ today }),
  });
}

/** Turn a failed demo start into a message the user can act on. */
export function demoErrorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : "Could not start the demo. Try again.";
}
