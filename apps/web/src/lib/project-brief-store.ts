import {
  EMPTY_PROJECT_BRIEF,
  normalizeBriefInput,
  type ProjectBriefInput,
  type StoredProjectBrief,
} from "@/lib/project-brief";

type BriefState = {
  briefs: Record<string, StoredProjectBrief>;
};

type GlobalBriefs = typeof globalThis & { __devintelProjectBriefStore?: BriefState };

function state(): BriefState {
  const globalRef = globalThis as GlobalBriefs;
  globalRef.__devintelProjectBriefStore ??= { briefs: {} };
  return globalRef.__devintelProjectBriefStore;
}

export function resetProjectBriefStoreForTests(): void {
  const globalRef = globalThis as GlobalBriefs;
  globalRef.__devintelProjectBriefStore = { briefs: {} };
}

export function getProjectBrief(projectId: string): StoredProjectBrief | null {
  return state().briefs[projectId] ?? null;
}

export function upsertProjectBrief(input: {
  projectId: string;
  organizationName: string;
  projectName: string;
  projectDescription: string | null;
  brief: ProjectBriefInput;
}): StoredProjectBrief {
  const stored: StoredProjectBrief = {
    ...normalizeBriefInput(input.brief),
    projectId: input.projectId,
    organizationName: input.organizationName,
    projectName: input.projectName,
    projectDescription: input.projectDescription,
    updatedAt: new Date().toISOString(),
  };
  state().briefs[input.projectId] = stored;
  return stored;
}

export function ensureProjectBrief(input: {
  projectId: string;
  organizationName: string;
  projectName: string;
  projectDescription: string | null;
}): StoredProjectBrief {
  const existing = getProjectBrief(input.projectId);
  if (existing) {
    return {
      ...existing,
      organizationName: input.organizationName,
      projectName: input.projectName,
      projectDescription: input.projectDescription,
    };
  }
  return upsertProjectBrief({
    ...input,
    brief: EMPTY_PROJECT_BRIEF,
  });
}
