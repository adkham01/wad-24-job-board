import type { ErrorRequestHandler } from "express";

/** An error whose message is safe to send to the client. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ApiError) {
    response.status(error.status).json({ error: error.message });
    return;
  }

  // Express's body parser reports bad requests with a 4xx `status`.
  if (error instanceof Error && "status" in error && typeof error.status === "number" && error.status < 500) {
    response.status(error.status).json({ error: "Invalid request" });
    return;
  }

  console.error("Request failed", error);
  response.status(500).json({ error: "Internal server error" });
};
