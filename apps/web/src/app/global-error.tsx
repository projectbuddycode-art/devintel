"use client";

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center text-foreground">
        <h1 className="font-heading text-xl font-semibold">DevIntel failed to load</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          A root-level error stopped the application. Retry the render or restart the development
          server.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
