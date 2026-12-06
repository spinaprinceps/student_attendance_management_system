import { ZodError } from "zod";

export function errorHandler(error, req, res, _next) {
  if (error instanceof ZodError) {
    return res
      .status(422)
      .json({
        success: false,
        message: "Validation failed",
        errors: error.issues,
      });
  }
  if (error.code === 11000) {
    return res
      .status(409)
      .json({
        success: false,
        message: "A record with this identifier already exists",
        errors: [],
      });
  }
  const status =
    error.status ||
    (error.code === "LIMIT_FILE_SIZE"
      ? 413
      : error.name === "CastError"
        ? 400
        : 500);
  res.status(status).json({
    success: false,
    message:
      status === 500 ? "The request could not be completed" : error.message,
    errors: error.errors || [],
  });
}
