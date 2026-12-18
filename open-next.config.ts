import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No ISR or cached routes are used in v1, so the default in-memory config is
// enough. Add an R2 incremental cache only when a route needs server caching.
export default defineCloudflareConfig();
