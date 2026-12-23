import { describe, expect, it } from "vitest";
import {
  AI_OPENAI_BASE_URL,
  AI_OPENAI_MODEL,
  AI_PROVIDER_OPTIONS,
  getAiProviderOption,
  hasServerAiKey,
  parseAiProviderId,
  resolveServerAiBackupEnv,
  resolveServerAiEnv,
} from "@/lib/ai/providers";

const ENV_KEYS = [
  "AI_PROVIDER",
  "AI_API_KEY",
  "AI_PROVIDER_API_KEY",
  "AI_BASE_URL",
  "AI_MODEL",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_AI_API_KEY",
  "GOOGLE_API_KEY",
  "GROQ_API_KEY",
  "OPENROUTER_API_KEY",
  "XAI_API_KEY",
  "MISTRAL_API_KEY",
  "DEEPSEEK_API_KEY",
  "TOGETHER_API_KEY",
  "CEREBRAS_API_KEY",
  "AI_BACKUP_PROVIDER",
  "AI_BACKUP_API_KEY",
  "AI_BACKUP_PROVIDER_API_KEY",
  "AI_BACKUP_BASE_URL",
  "AI_BACKUP_MODEL",
] as const;

function cleanEnv(extra: Record<string, string> = {}) {
  const env: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) delete env[key];
  return { ...env, ...extra };
}

describe("AI provider presets", () => {
  it("includes Google AI Studio and Groq with an OpenAI-compatible URL and model", () => {
    const google = getAiProviderOption("google");
    expect(google.label).toContain("Google AI Studio");
    expect(google.baseUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai",
    );
    expect(google.defaultModel).toMatch(/^gemini-/);
    expect(google.keyUrl).toBe("https://aistudio.google.com/apikey");
    expect(google.steps.length).toBeGreaterThanOrEqual(3);

    const groq = getAiProviderOption("groq");
    expect(groq.baseUrl).toBe("https://api.groq.com/openai/v1");
    expect(groq.defaultModel.length).toBeGreaterThan(0);
    expect(groq.keyUrl).toBe("https://console.groq.com/keys");
  });

  it("gives every preset a unique id and HTTPS endpoints", () => {
    const ids = AI_PROVIDER_OPTIONS.map((option) => option.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const option of AI_PROVIDER_OPTIONS) {
      if (!option.keyUrl) continue;
      expect(new URL(option.keyUrl).protocol).toBe("https:");
      if (option.baseUrl) {
        expect(new URL(option.baseUrl).protocol).toBe("https:");
      }
      expect(option.steps.length).toBeGreaterThan(0);
    }
  });

  it("parses provider aliases and ignores unknown names", () => {
    expect(parseAiProviderId(" Gemini ")).toBe("google");
    expect(parseAiProviderId("google-ai-studio")).toBe("google");
    expect(parseAiProviderId("GROQ")).toBe("groq");
    expect(parseAiProviderId("x-ai")).toBe("xai");
    expect(parseAiProviderId("")).toBeNull();
    expect(parseAiProviderId("not-a-provider")).toBeNull();
  });
});

describe("server AI env resolution", () => {
  it("returns null when no key is set", () => {
    expect(resolveServerAiEnv(cleanEnv())).toBeNull();
    expect(hasServerAiKey(cleanEnv())).toBe(false);
  });

  it("keeps the legacy OpenAI defaults for AI_API_KEY and OPENAI_API_KEY", () => {
    expect(resolveServerAiEnv(cleanEnv({ AI_API_KEY: "sk-ai" }))).toEqual({
      provider: "openai",
      apiKey: "sk-ai",
      baseUrl: AI_OPENAI_BASE_URL,
      model: AI_OPENAI_MODEL,
    });
    expect(resolveServerAiEnv(cleanEnv({ OPENAI_API_KEY: "sk-openai" }))).toEqual({
      provider: "openai",
      apiKey: "sk-openai",
      baseUrl: AI_OPENAI_BASE_URL,
      model: AI_OPENAI_MODEL,
    });
  });

  it("uses the provider preset chosen by AI_PROVIDER", () => {
    expect(
      resolveServerAiEnv(
        cleanEnv({ AI_PROVIDER: "google", AI_API_KEY: "gm-key" }),
      ),
    ).toEqual({
      provider: "google",
      apiKey: "gm-key",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      model: "gemini-2.5-flash",
    });
    expect(
      resolveServerAiEnv(cleanEnv({ AI_PROVIDER: "groq", GROQ_API_KEY: "gsk_1" })),
    ).toMatchObject({
      provider: "groq",
      apiKey: "gsk_1",
      baseUrl: "https://api.groq.com/openai/v1",
    });
  });

  it("honors AI_BASE_URL and AI_MODEL overrides", () => {
    expect(
      resolveServerAiEnv(
        cleanEnv({
          AI_PROVIDER: "groq",
          GROQ_API_KEY: "gsk_1",
          AI_BASE_URL: "https://gateway.example.com/v1",
          AI_MODEL: "custom-model",
        }),
      ),
    ).toEqual({
      provider: "groq",
      apiKey: "gsk_1",
      baseUrl: "https://gateway.example.com/v1",
      model: "custom-model",
    });
  });

  it("detects the provider from AI_API_KEY when AI_PROVIDER is unset", () => {
    expect(
      resolveServerAiEnv(cleanEnv({ AI_API_KEY: "AIzaSyExampleGoogleKey" })),
    ).toMatchObject({
      provider: "google",
      apiKey: "AIzaSyExampleGoogleKey",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      model: "gemini-2.5-flash",
    });
    expect(
      resolveServerAiEnv(cleanEnv({ AI_API_KEY: "gsk_exampleGroqKey" })),
    ).toMatchObject({ provider: "groq", apiKey: "gsk_exampleGroqKey" });
    expect(
      resolveServerAiEnv(cleanEnv({ AI_API_KEY: "sk-or-exampleOpenRouter" })),
    ).toMatchObject({ provider: "openrouter" });
    expect(
      resolveServerAiEnv(cleanEnv({ AI_API_KEY: "xai-exampleKey" })),
    ).toMatchObject({ provider: "xai" });
  });

  it("picks the first provider key when AI_PROVIDER is unset", () => {
    expect(
      resolveServerAiEnv(cleanEnv({ GROQ_API_KEY: "gsk_1" })),
    ).toMatchObject({ provider: "groq", apiKey: "gsk_1" });
    expect(
      resolveServerAiEnv(
        cleanEnv({ GEMINI_API_KEY: "gm-1", GROQ_API_KEY: "gsk_1" }),
      ),
    ).toMatchObject({ provider: "google", apiKey: "gm-1" });
    // OpenAI keys keep priority for backward compatibility.
    expect(
      resolveServerAiEnv(
        cleanEnv({ OPENAI_API_KEY: "sk-openai", GROQ_API_KEY: "gsk_1" }),
      ),
    ).toMatchObject({ provider: "openai", apiKey: "sk-openai" });
  });

  it("supports a custom provider with AI_BASE_URL and AI_MODEL", () => {
    expect(
      resolveServerAiEnv(
        cleanEnv({
          AI_PROVIDER: "custom",
          AI_API_KEY: "sk-custom",
          AI_BASE_URL: "https://api.example.com/v1",
          AI_MODEL: "my-model",
        }),
      ),
    ).toEqual({
      provider: "custom",
      apiKey: "sk-custom",
      baseUrl: "https://api.example.com/v1",
      model: "my-model",
    });
    expect(
      resolveServerAiEnv(cleanEnv({ AI_PROVIDER: "custom", AI_API_KEY: "k" })),
    ).toMatchObject({
      baseUrl: AI_OPENAI_BASE_URL,
      model: AI_OPENAI_MODEL,
    });
  });

  it("does not use another provider's key when AI_PROVIDER names one", () => {
    expect(
      resolveServerAiEnv(cleanEnv({ AI_PROVIDER: "google", GROQ_API_KEY: "gsk_1" })),
    ).toBeNull();
    expect(hasServerAiKey(cleanEnv({ AI_PROVIDER: "groq", GROQ_API_KEY: "x" }))).toBe(
      true,
    );
  });

  it("resolves a Groq backup automatically when the primary is another provider", () => {
    const env = cleanEnv({ GEMINI_API_KEY: "gm-1", GROQ_API_KEY: "gsk_backup" });
    const primary = resolveServerAiEnv(env);
    expect(primary?.provider).toBe("google");
    expect(resolveServerAiBackupEnv(env, primary)).toEqual({
      provider: "groq",
      apiKey: "gsk_backup",
      baseUrl: "https://api.groq.com/openai/v1",
      model: getAiProviderOption("groq").defaultModel,
    });
    // A Groq key that is already the primary is not a second backup.
    const groqEnv = cleanEnv({ GROQ_API_KEY: "gsk_only" });
    const groqPrimary = resolveServerAiEnv(groqEnv);
    expect(groqPrimary?.provider).toBe("groq");
    expect(resolveServerAiBackupEnv(groqEnv, groqPrimary)).toBeNull();
    expect(resolveServerAiBackupEnv(cleanEnv())).toBeNull();
  });

  it("supports an explicit backup provider and key", () => {
    const primary = {
      apiKey: "gm-1",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      model: "gemini-2.5-flash",
    };
    expect(
      resolveServerAiBackupEnv(
        cleanEnv({
          AI_BACKUP_PROVIDER: "groq",
          AI_BACKUP_API_KEY: "gsk_explicit",
          AI_BACKUP_MODEL: "llama-3.1-8b-instant",
        }),
        primary,
      ),
    ).toEqual({
      provider: "groq",
      apiKey: "gsk_explicit",
      baseUrl: "https://api.groq.com/openai/v1",
      model: "llama-3.1-8b-instant",
    });
    expect(
      resolveServerAiBackupEnv(
        cleanEnv({ AI_BACKUP_API_KEY: "AIza-backup-key" }),
        primary,
      ),
    ).toMatchObject({ provider: "google", apiKey: "AIza-backup-key" });
    // A provider-only backup setting still becomes available to the app.
    expect(
      hasServerAiKey(cleanEnv({ AI_PROVIDER: "google", GROQ_API_KEY: "gsk_backup" })),
    ).toBe(true);
  });
});
