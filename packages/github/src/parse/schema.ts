export type ExtractedSchemaObject = {
  kind: "table" | "enum" | "view" | "model";
  name: string;
  excerpt: string;
};

export function extractSchemaObjects(path: string, content: string): ExtractedSchemaObject[] {
  const objects: ExtractedSchemaObject[] = [];
  if (path.endsWith(".sql") || path.includes("/migrations/")) {
    for (const match of content.matchAll(
      /create\s+table\s+(?:if\s+not\s+exists\s+)?([a-zA-Z0-9_.]+)/gi,
    )) {
      const name = match[1];
      if (name) {
        objects.push({ kind: "table", name: name.replace(/^public\./, ""), excerpt: match[0] });
      }
    }
    for (const match of content.matchAll(/create\s+type\s+([a-zA-Z0-9_.]+)\s+as\s+enum/gi)) {
      const name = match[1];
      if (name) {
        objects.push({ kind: "enum", name, excerpt: match[0] });
      }
    }
    for (const match of content.matchAll(/create\s+(?:or\s+replace\s+)?view\s+([a-zA-Z0-9_.]+)/gi)) {
      const name = match[1];
      if (name) {
        objects.push({ kind: "view", name, excerpt: match[0] });
      }
    }
  }
  if (path.endsWith(".prisma")) {
    for (const match of content.matchAll(/^model\s+(\w+)/gm)) {
      const name = match[1];
      if (name) {
        objects.push({ kind: "model", name, excerpt: `model ${name}` });
      }
    }
    for (const match of content.matchAll(/^enum\s+(\w+)/gm)) {
      const name = match[1];
      if (name) {
        objects.push({ kind: "enum", name, excerpt: `enum ${name}` });
      }
    }
  }
  return objects;
}
