"use client";

import { ErrorState } from "@/components/states/error-state";
import { useEffect } from "react";

export default function ConsoleError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const description =
    error instanceof Error
      ? error.message
      : "The workspace failed to render this surface.";

  return (
    <ErrorState
      title="Workspace error"
      description={description}
      onRetry={() => retry()}
      className="min-h-[50vh]"
    />
  );
}
