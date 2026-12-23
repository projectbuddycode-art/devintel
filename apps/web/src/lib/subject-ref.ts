export function subjectRef(input: {
  title: string;
  sourceRef: string;
  statement: string;
  kind: "requirement" | "business_rule";
}): string {
  const pattern = input.kind === "business_rule" ? /\bBR-\d+\b/i : /\bREQ-\d+\b/i;
  const match =
    input.title.match(pattern)?.[0] ??
    input.sourceRef.match(pattern)?.[0] ??
    input.statement.match(pattern)?.[0];
  return match ? match.toUpperCase() : input.title;
}
