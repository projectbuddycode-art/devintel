import { extractionItemSchema, type ExtractionItemDraft } from "../schemas";

type SectionName =
  | "objectives"
  | "requirements"
  | "acceptance"
  | "rules"
  | "workflows"
  | "dependencies"
  | "other";

const HEADING = /^(#{1,6}|[A-Z][A-Z0-9 ]{2,}|.*:)\s*(.*)$/;

function classifyHeading(value: string): SectionName {
  const text = value.toLowerCase();
  if (text.includes("objective") || text.includes("goal")) {
    return "objectives";
  }
  if (text.includes("acceptance")) {
    return "acceptance";
  }
  if (text.includes("business rule") || text.includes("rules")) {
    return "rules";
  }
  if (text.includes("workflow") || text.includes("process")) {
    return "workflows";
  }
  if (text.includes("dependenc")) {
    return "dependencies";
  }
  if (text.includes("requirement")) {
    return "requirements";
  }
  return "other";
}

function stripBullet(line: string): string {
  return line
    .replace(/\|/g, " ")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitKey(line: string): { key: string | null; text: string } {
  const match = stripBullet(line).match(/^([A-Z]{2,5}-\d+)[:.\s]+(.+)$/);
  if (!match) {
    return { key: null, text: stripBullet(line) };
  }
  const key = match[1];
  const text = match[2];
  if (!key || !text) {
    return { key: null, text: stripBullet(line) };
  }
  return { key, text: text.trim() };
}

function draft(
  item: Omit<ExtractionItemDraft, "payload" | "sortOrder"> & {
    payload?: Record<string, unknown>;
    sortOrder?: number;
  },
  sortOrder: number,
): ExtractionItemDraft {
  return extractionItemSchema.parse({
    ...item,
    payload: item.payload ?? {},
    sortOrder,
  });
}

export function extractExplicitItems(input: {
  title: string;
  text: string;
}): ExtractionItemDraft[] {
  const lines = input.text.replace(/\r\n/g, "\n").split("\n");
  const items: ExtractionItemDraft[] = [];
  let section: SectionName = "other";
  let sectionTitle = "Document";
  let workflowBuffer: string[] = [];
  let workflowTitle = "Workflow";
  let sortOrder = 0;

  function flushWorkflow(): void {
    if (workflowBuffer.length === 0) {
      return;
    }
    const statement = workflowBuffer.join(" → ");
    items.push(
      draft(
        {
          stableKey: `WF-${items.filter((item) => item.kind === "workflow").length + 1}`,
          kind: "workflow",
          provenance: "explicit",
          title: workflowTitle,
          statement,
          sourceRef: sectionTitle,
          quote: workflowBuffer.join("\n"),
        },
        sortOrder++,
      ),
    );
    workflowBuffer = [];
  }

  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0) {
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/) ?? (line.endsWith(":") ? [line, "", line.slice(0, -1)] : null);
    if (headingMatch && headingMatch[2] && !line.startsWith("-") && HEADING.test(line)) {
      if (/^#{1,6}\s+/.test(line) || (line.endsWith(":") && stripBullet(line) === line)) {
        flushWorkflow();
        sectionTitle = headingMatch[2].trim();
        section = classifyHeading(sectionTitle);
        if (section === "workflows") {
          workflowTitle = sectionTitle;
        }
        continue;
      }
    }

    if (section === "workflows" && /^\d+[.)]/.test(line)) {
      workflowBuffer.push(stripBullet(line));
      continue;
    }

    const { key, text } = splitKey(line);
    if (text.length < 8) {
      continue;
    }

    if (section === "objectives" || key?.startsWith("OBJ-")) {
      items.push(
        draft(
          {
            stableKey: key ?? `OBJ-${items.filter((item) => item.kind === "objective").length + 1}`,
            kind: "objective",
            provenance: "explicit",
            title: key ?? text.slice(0, 80),
            statement: text,
            sourceRef: sectionTitle,
            quote: line,
          },
          sortOrder++,
        ),
      );
      continue;
    }

    if (section === "rules" || key?.startsWith("BR-")) {
      items.push(
        draft(
          {
            stableKey: key ?? `BR-${items.filter((item) => item.kind === "business_rule").length + 1}`,
            kind: "business_rule",
            provenance: "explicit",
            title: key ?? text.slice(0, 80),
            statement: text,
            sourceRef: sectionTitle,
            quote: line,
          },
          sortOrder++,
        ),
      );
      continue;
    }

    if (section === "dependencies" || key?.startsWith("DEP-")) {
      items.push(
        draft(
          {
            stableKey: key ?? `DEP-${items.filter((item) => item.kind === "dependency").length + 1}`,
            kind: "dependency",
            provenance: "explicit",
            title: key ?? text.slice(0, 80),
            statement: text,
            sourceRef: sectionTitle,
            quote: line,
          },
          sortOrder++,
        ),
      );
      continue;
    }

    if (section === "acceptance" || /^\s*(given|then|when)\b/i.test(text) || text.includes("Given ")) {
      const requirementKey = key?.startsWith("REQ-") ? key : undefined;
      items.push(
        draft(
          {
            stableKey: `AC-${items.filter((item) => item.kind === "acceptance_criterion").length + 1}`,
            kind: "acceptance_criterion",
            provenance: "explicit",
            title: requirementKey ?? "Acceptance criterion",
            statement: text,
            sourceRef: sectionTitle,
            quote: line,
            payload: requirementKey ? { requirementKey } : {},
          },
          sortOrder++,
        ),
      );
      continue;
    }

    if (
      section === "requirements" ||
      key?.startsWith("REQ-") ||
      /\bshall\b/i.test(text)
    ) {
      items.push(
        draft(
          {
            stableKey: key ?? `REQ-${items.filter((item) => item.kind === "requirement").length + 1}`,
            kind: "requirement",
            provenance: "explicit",
            title: key ?? text.slice(0, 80),
            statement: text,
            sourceRef: sectionTitle,
            quote: line,
          },
          sortOrder++,
        ),
      );
    }
  }

  flushWorkflow();
  return items;
}

export function detectAmbiguitiesAndContradictions(
  items: ExtractionItemDraft[],
  text: string,
): ExtractionItemDraft[] {
  const extras: ExtractionItemDraft[] = [];
  let sortOrder = items.length;

  const openMarkers = text.match(/.*\b(TBD|TODO|FIXME|unclear|to be confirmed)\b.*/gi) ?? [];
  for (const [index, line] of openMarkers.entries()) {
    extras.push(
      extractionItemSchema.parse({
        stableKey: `AMB-${index + 1}`,
        kind: "ambiguity",
        provenance: "explicit",
        title: "Ambiguous or unresolved statement",
        statement: line.trim(),
        sourceRef: "Open questions",
        quote: line.trim(),
        payload: {},
        sortOrder: sortOrder++,
      }),
    );
  }

  const requirements = items.filter((item) => item.kind === "requirement");
  for (const left of requirements) {
    const leftNeg = /\bshall not\b/i.test(left.statement);
    for (const right of requirements) {
      if (left.stableKey >= right.stableKey) {
        continue;
      }
      const rightNeg = /\bshall not\b/i.test(right.statement);
      if (leftNeg === rightNeg) {
        continue;
      }
      const leftCore = left.statement.replace(/\bshall not\b/gi, "shall").toLowerCase();
      const rightCore = right.statement.replace(/\bshall not\b/gi, "shall").toLowerCase();
      const overlap = sharedTokens(leftCore, rightCore);
      if (overlap >= 3) {
        extras.push(
          extractionItemSchema.parse({
            stableKey: `CON-${left.stableKey}-${right.stableKey}`,
            kind: "contradiction",
            provenance: "explicit",
            title: `Conflict between ${left.stableKey} and ${right.stableKey}`,
            statement: `${left.statement} Conflicts with: ${right.statement}`,
            sourceRef: `${left.sourceRef} / ${right.sourceRef}`,
            quote: `${left.quote ?? left.statement}\n${right.quote ?? right.statement}`,
            payload: { left: left.stableKey, right: right.stableKey },
            sortOrder: sortOrder++,
          }),
        );
      }
    }
  }

  return extras;
}

function sharedTokens(left: string, right: string): number {
  const stop = new Set(["the", "a", "an", "to", "for", "and", "or", "of", "in", "on", "shall", "system"]);
  const leftTokens = new Set(left.split(/[^a-z0-9]+/).filter((token) => token.length > 2 && !stop.has(token)));
  let count = 0;
  for (const token of right.split(/[^a-z0-9]+/)) {
    if (leftTokens.has(token)) {
      count += 1;
    }
  }
  return count;
}
