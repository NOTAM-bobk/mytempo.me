export type AiFailureKind =
  | "not_configured"
  | "invalid_base_url"
  | "unauthorized"
  | "not_found"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response";

export class AiRequestError extends Error {
  readonly kind: AiFailureKind;
  readonly status?: number;
  readonly detail?: string;

  constructor(kind: AiFailureKind, status?: number, detail?: string) {
    super(`AI request failed: ${kind}`);
    this.name = "AiRequestError";
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

export type AiConnectFailure = {
  status: number;
  code: string;
  message: string;
  field?: "apiKey" | "baseUrl" | "model";
  retryAfterSeconds?: number;
};

function providerHint(detail: string | undefined, maxLength = 100): string {
  if (!detail) return "";
  const cleaned = detail.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return ` Provider said: ${cleaned.slice(0, maxLength)}`;
}

export function aiConnectFailure(error: unknown): AiConnectFailure {
  if (error instanceof AiRequestError) {
    switch (error.kind) {
      case "invalid_base_url":
        return {
          status: 400,
          code: "invalid_ai_base_url",
          field: "baseUrl",
          message:
            "Enter a public API base URL, like https://api.openai.com/v1.",
        };
      case "unauthorized":
        return {
          status: 401,
          code: "invalid_ai_key",
          field: "apiKey",
          message: `The AI provider did not accept this API key. Check that it matches the chosen provider.${providerHint(error.detail)}`,
        };
      case "not_found":
        return {
          status: 404,
          code: "invalid_ai_base_url",
          field: "baseUrl",
          message: `The AI provider has no API at this base URL. Use an OpenAI-compatible URL like https://api.openai.com/v1.${providerHint(error.detail)}`,
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message: "The AI provider is busy. Wait a minute, then try again.",
          retryAfterSeconds: 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          field: "baseUrl",
          message: "Could not reach the AI provider. Check the base URL and your connection.",
        };
      case "upstream": {
        if (
          error.detail &&
          /model/i.test(error.detail) &&
          /(not found|does not exist|invalid|unknown|unsupported|unavailable|access|permission|does not have)/i.test(
            error.detail,
          )
        ) {
          return {
            status: 400,
            code: "invalid_ai_model",
            field: "model",
            message: `The AI provider did not accept this model. Try another model name, like the default for this provider.${providerHint(error.detail)}`,
          };
        }
        return {
          status: 502,
          code: "ai_provider_error",
          message: `The AI provider returned an error. Check the base URL and try again.${providerHint(error.detail)}`,
        };
      }
      case "invalid_response":
      case "not_configured":
        return {
          status: 502,
          code: "ai_provider_error",
          message: "The AI provider returned an error. Check the base URL and try again.",
        };
    }
  }
  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}

export type AiChatFailure = {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
};

export function aiChatFailure(error: unknown): AiChatFailure {
  if (error instanceof AiRequestError) {
    switch (error.kind) {
      case "not_configured":
        return {
          status: 409,
          code: "ai_not_configured",
          message: "Add an AI key in Settings to use the assistant.",
        };
      case "invalid_base_url":
        return {
          status: 400,
          code: "ai_invalid_base_url",
          message:
            "The AI base URL must be a public HTTPS address. Update it in Settings.",
        };
      case "unauthorized":
        return {
          status: 401,
          code: "ai_key_rejected",
          message: "The AI provider rejected the key. Update it in Settings.",
        };
      case "not_found":
        return {
          status: 502,
          code: "ai_not_found",
          message:
            "The AI provider did not find this model or API. Check the model and base URL in Settings.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message: "The AI provider is busy. Wait a minute, then try again.",
          retryAfterSeconds: 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          message: "Could not reach the AI provider. Try again.",
        };
      case "upstream": {
        const detail = error.detail ? ` ${error.detail}` : "";
        return {
          status: 502,
          code: "ai_provider_error",
          message: `The AI provider returned an error.${detail}`.trim(),
        };
      }
      case "invalid_response":
        return {
          status: 502,
          code: "ai_invalid_response",
          message: "The AI provider sent an answer mytempo.me could not read. Try again.",
        };
    }
  }
  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}
