import { NextResponse } from "next/server";

export type JsonErrorOptions = {
  field?: string;
  headers?: Record<string, string>;
};

export function jsonError(
  status: number,
  code: string,
  message: string,
  options: JsonErrorOptions = {},
): NextResponse {
  const response = NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options.field ? { field: options.field } : {}),
      },
    },
    { status },
  );

  response.headers.set("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(options.headers ?? {})) {
    response.headers.set(key, value);
  }

  return response;
}
