export type DeclaredDependency = {
  name: string;
  sourcePath: string;
};

export function detectFrameworks(files: ReadonlyMap<string, string>): string[] {
  const found = new Set<string>();
  const packageJson = files.get("package.json") ?? findBySuffix(files, "/package.json");
  if (packageJson) {
    const names = dependencyNames(packageJson);
    if (names.has("next")) {
      found.add("Next.js");
    }
    if (names.has("express")) {
      found.add("Express");
    }
    if (names.has("fastify")) {
      found.add("Fastify");
    }
    if (names.has("@nestjs/core")) {
      found.add("NestJS");
    }
    if (names.has("react")) {
      found.add("React");
    }
  }

  const pyproject = files.get("pyproject.toml") ?? findBySuffix(files, "/pyproject.toml");
  const requirements = files.get("requirements.txt") ?? findBySuffix(files, "/requirements.txt");
  const pythonManifest = `${pyproject ?? ""}\n${requirements ?? ""}`.toLowerCase();
  if (pythonManifest.includes("fastapi")) {
    found.add("FastAPI");
  }
  if (pythonManifest.includes("flask")) {
    found.add("Flask");
  }
  if (pythonManifest.includes("django")) {
    found.add("Django");
  }

  if (files.has("go.mod") || findBySuffix(files, "/go.mod")) {
    found.add("Go");
  }
  if (files.has("Cargo.toml") || findBySuffix(files, "/Cargo.toml")) {
    found.add("Rust");
  }
  if ([...files.keys()].some((path) => path.endsWith(".prisma"))) {
    found.add("Prisma");
  }

  return [...found].sort();
}

export function detectBuildSystems(files: ReadonlyMap<string, string>): string[] {
  const found = new Set<string>();
  if (hasFile(files, "turbo.json")) {
    found.add("Turborepo");
  }
  if (hasFile(files, "pnpm-workspace.yaml")) {
    found.add("pnpm workspaces");
  }
  if (hasFile(files, "lerna.json")) {
    found.add("Lerna");
  }
  if (hasFile(files, "nx.json")) {
    found.add("Nx");
  }
  if (hasFile(files, "Dockerfile") || hasFile(files, "dockerfile")) {
    found.add("Docker");
  }
  if (hasFile(files, "Makefile") || hasFile(files, "makefile")) {
    found.add("Make");
  }
  if (hasFile(files, "Cargo.toml")) {
    found.add("Cargo");
  }
  if (hasFile(files, "go.mod")) {
    found.add("Go modules");
  }
  if (hasFile(files, "pom.xml")) {
    found.add("Maven");
  }
  if ([...files.keys()].some((path) => /(?:^|\/)build\.gradle(?:\.kts)?$/u.test(path.replaceAll("\\", "/")))) {
    found.add("Gradle");
  }
  if (hasFile(files, "pyproject.toml")) {
    found.add("Python project");
  }
  if (
    hasFile(files, "next.config.ts") ||
    hasFile(files, "next.config.js") ||
    hasFile(files, "next.config.mjs")
  ) {
    found.add("Next.js");
  }
  const packageJson = files.get("package.json") ?? findBySuffix(files, "/package.json");
  if (packageJson) {
    found.add("Node.js");
  }
  return [...found].sort();
}

export function detectPackageManagers(files: ReadonlyMap<string, string>): string[] {
  const found = new Set<string>();
  const packageJsonPath = files.has("package.json")
    ? "package.json"
    : [...files.keys()].find((path) => path.replaceAll("\\", "/").endsWith("/package.json"));
  if (packageJsonPath) {
    const content = files.get(packageJsonPath);
    const field = packageManagerField(content ?? "");
    if (field) {
      found.add(field);
    }
  }
  if (hasFile(files, "Cargo.toml")) {
    found.add("Cargo");
  }
  if (hasFile(files, "go.mod")) {
    found.add("Go modules");
  }
  if (hasFile(files, "pyproject.toml") || hasFile(files, "requirements.txt")) {
    found.add("Python");
  }
  if (hasFile(files, "Gemfile")) {
    found.add("Bundler");
  }
  if (hasFile(files, "composer.json")) {
    found.add("Composer");
  }
  return [...found].sort();
}

export function extractDeclaredDependencies(files: ReadonlyMap<string, string>): DeclaredDependency[] {
  const dependencies: DeclaredDependency[] = [];
  const seen = new Set<string>();
  for (const [path, content] of files) {
    const normalized = path.replaceAll("\\", "/");
    if (normalized === "package.json" || normalized.endsWith("/package.json")) {
      for (const name of dependencyNames(content)) {
        const key = `${normalized}:${name}`;
        if (!seen.has(key)) {
          seen.add(key);
          dependencies.push({ name, sourcePath: normalized });
        }
      }
    }
    if (normalized === "requirements.txt" || normalized.endsWith("/requirements.txt")) {
      for (const name of pythonRequirementNames(content)) {
        const key = `${normalized}:${name}`;
        if (!seen.has(key)) {
          seen.add(key);
          dependencies.push({ name, sourcePath: normalized });
        }
      }
    }
    if (normalized === "go.mod" || normalized.endsWith("/go.mod")) {
      for (const name of goModuleNames(content)) {
        const key = `${normalized}:${name}`;
        if (!seen.has(key)) {
          seen.add(key);
          dependencies.push({ name, sourcePath: normalized });
        }
      }
    }
  }
  return dependencies.sort((left, right) => left.name.localeCompare(right.name));
}

function hasFile(files: ReadonlyMap<string, string>, name: string): boolean {
  if (files.has(name)) {
    return true;
  }
  const needle = `/${name}`;
  for (const path of files.keys()) {
    const normalized = path.replaceAll("\\", "/");
    if (normalized === name || normalized.endsWith(needle)) {
      return true;
    }
  }
  return false;
}

function packageManagerField(packageJson: string): string | null {
  try {
    const parsed: unknown = JSON.parse(packageJson);
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }
    const value = (parsed as Record<string, unknown>)["packageManager"];
    if (typeof value !== "string") {
      return null;
    }
    const name = value.split("@")[0]?.trim();
    return name && name.length > 0 ? name : null;
  } catch {
    return null;
  }
}

function pythonRequirementNames(content: string): string[] {
  const names: string[] = [];
  for (const line of content.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("-")) {
      continue;
    }
    const name = trimmed.split(/[=<>!~\[]/u)[0]?.trim();
    if (name) {
      names.push(name);
    }
  }
  return names;
}

function goModuleNames(content: string): string[] {
  const names: string[] = [];
  for (const match of content.matchAll(/^\t([^\s]+)\s+v/gmu)) {
    const name = match[1];
    if (name) {
      names.push(name);
    }
  }
  return names;
}

function findBySuffix(files: ReadonlyMap<string, string>, suffix: string): string | undefined {
  for (const [path, content] of files) {
    if (path.endsWith(suffix) || path === suffix.slice(1)) {
      return content;
    }
  }
  return undefined;
}

function dependencyNames(packageJson: string): Set<string> {
  try {
    const parsed: unknown = JSON.parse(packageJson);
    if (typeof parsed !== "object" || parsed === null) {
      return new Set();
    }
    const record = parsed as Record<string, unknown>;
    const names = new Set<string>();
    for (const key of ["dependencies", "devDependencies", "peerDependencies"]) {
      const group = record[key];
      if (typeof group === "object" && group !== null) {
        for (const name of Object.keys(group)) {
          names.add(name);
        }
      }
    }
    return names;
  } catch {
    return new Set();
  }
}
