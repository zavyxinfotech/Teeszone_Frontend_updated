"use client";

export function friendlyErrorMessage(
  err: unknown,
  fallback = "Something went wrong. Please try again in a moment."
): string {
  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
        ? err.message
        : err && typeof err === "object" && "message" in err
          ? String((err as { message?: unknown }).message || "")
          : "";

  const msg = raw.trim();
  const lowered = msg.toLowerCase();

  if (!msg) return fallback;

  if (
    lowered.includes("temporarily unable to create your account") ||
    lowered.includes("an account with this email address already exists") ||
    lowered.includes("this contact number is already registered") ||
    lowered.includes("your passwords do not match") ||
    lowered.includes("please complete all required fields") ||
    lowered.includes("please enter a valid email address")
  ) {
    return msg;
  }

  if (
    lowered.includes("database") ||
    lowered.includes("prisma") ||
    lowered.includes("econnrefused") ||
    lowered.includes("enotfound") ||
    lowered.includes("mysql") ||
    lowered.includes("sql") ||
    lowered.includes("invocation")
  ) {
    return "We're temporarily unable to process your request. Please try again shortly.";
  }

  if (
    lowered.includes("file upload failed") ||
    (lowered.includes("upload") && lowered.includes("failed")) ||
    lowered.includes("s3") ||
    lowered.includes("multipart")
  ) {
    return "We couldn't upload your logo. Please check the file and try again.";
  }

  if (
    lowered.includes("internal server error") ||
    lowered.includes("server returned 5") ||
    lowered.includes("status 500") ||
    lowered.includes("unexpected token") ||
    lowered.includes("failed to fetch") ||
    lowered.includes("networkerror") ||
    lowered === "load failed"
  ) {
    return "Something went wrong. Please try again in a moment.";
  }

  if (
    lowered.includes("customer_id") ||
    lowered.includes("unauthorized") ||
    lowered.includes("authentication required") ||
    lowered.includes("invalid token") ||
    lowered.includes("jwt") ||
    lowered.includes("please log in")
  ) {
    return "Please log in to continue.";
  }

  if (lowered.startsWith("validation failed")) {
    return "Please check the entered details and try again.";
  }

  if (/^request failed\s*\(\d+\)$/i.test(msg)) {
    return "Something went wrong. Please try again in a moment.";
  }

  return msg;
}
