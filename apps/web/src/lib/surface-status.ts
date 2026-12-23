export const SURFACE_STATUSES = ["loading", "error", "empty", "ready"] as const;

export type SurfaceStatus = (typeof SURFACE_STATUSES)[number];

export function resolveSurfaceStatus(input: {
  isLoading: boolean;
  errorMessage: string | null;
  isEmpty: boolean;
}): SurfaceStatus {
  if (input.isLoading) {
    return "loading";
  }
  if (input.errorMessage) {
    return "error";
  }
  if (input.isEmpty) {
    return "empty";
  }
  return "ready";
}
