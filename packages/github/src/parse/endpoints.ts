export type ExtractedEndpoint = {
  method: string;
  path: string;
  framework: string;
};

export function extractEndpoints(filePath: string, content: string): ExtractedEndpoint[] {
  const endpoints: ExtractedEndpoint[] = [];

  for (const match of content.matchAll(
    /(?<!@)\b(?:app|router|server)\.(get|post|put|patch|delete|options|head)\(\s*['"`]([^'"`]+)['"`]/gi,
  )) {
    const method = match[1];
    const path = match[2];
    if (method && path) {
      endpoints.push({ method: method.toUpperCase(), path, framework: "Express" });
    }
  }

  for (const match of content.matchAll(
    /@(?:app|router)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/gi,
  )) {
    const method = match[1];
    const path = match[2];
    if (method && path) {
      endpoints.push({ method: method.toUpperCase(), path, framework: "FastAPI" });
    }
  }

  for (const match of content.matchAll(
    /@app\.route\(\s*['"`]([^'"`]+)['"`](?:\s*,\s*methods\s*=\s*\[([^\]]+)\])?/gi,
  )) {
    const path = match[1];
    const methods = match[2]
      ? match[2].split(",").map((item) => item.replace(/['"\s]/g, "").toUpperCase())
      : ["GET"];
    if (path) {
      for (const method of methods) {
        if (method) {
          endpoints.push({ method, path, framework: "Flask" });
        }
      }
    }
  }

  const nextPath = nextRoutePath(filePath);
  if (nextPath) {
    for (const match of content.matchAll(
      /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\b/g,
    )) {
      const method = match[1];
      if (method) {
        endpoints.push({ method, path: nextPath, framework: "Next.js" });
      }
    }
  }

  return endpoints;
}

function nextRoutePath(filePath: string): string | null {
  const normalized = filePath.replaceAll("\\", "/");
  if (!normalized.endsWith("/route.ts") && !normalized.endsWith("/route.js")) {
    return null;
  }
  const match = normalized.match(/\/app\/(.+)\/route\.(?:ts|js)$/);
  const relative = match?.[1];
  if (!relative) {
    return null;
  }
  const segments = relative
    .split("/")
    .filter((segment) => segment.length > 0 && !segment.startsWith("("))
    .map((segment) => {
      const catchAll = segment.match(/^\[\.\.\.(.+)\]$/);
      if (catchAll?.[1]) {
        return `:${catchAll[1]}`;
      }
      const dynamic = segment.match(/^\[(.+)\]$/);
      if (dynamic?.[1]) {
        return `:${dynamic[1]}`;
      }
      return segment;
    });
  return `/${segments.join("/")}`;
}
