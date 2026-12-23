import { z } from "zod";
import type { AlignmentFinding } from "./types";

const noteSchema = z.object({
  requirementRef: z.string().min(1),
  conclusion: z.string().min(1),
});

const responseSchema = z.object({
  notes: z.array(noteSchema),
});

export type AlignmentAiGateway = {
  configured: boolean;
  review(findings: AlignmentFinding[]): Promise<{ requirementRef: string; conclusion: string }[]>;
};

export function applyAiConclusions(
  findings: AlignmentFinding[],
  notes: readonly { requirementRef: string; conclusion: string }[],
): AlignmentFinding[] {
  return findings.map((finding) => {
    const note = notes.find((item) => item.requirementRef === finding.requirementRef);
    if (!note) {
      return finding;
    }
    return {
      ...finding,
      aiConclusion: note.conclusion,
    };
  });
}

export function parseAiNotes(value: unknown): { requirementRef: string; conclusion: string }[] {
  const parsed = responseSchema.safeParse(value);
  if (!parsed.success) {
    return [];
  }
  return parsed.data.notes;
}

export function createDisabledAlignmentGateway(): AlignmentAiGateway {
  return {
    configured: false,
    async review() {
      return [];
    },
  };
}
