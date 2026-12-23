export const PROJECT_INDUSTRIES = [
  "software",
  "fintech",
  "healthcare",
  "education",
  "retail",
  "other",
] as const;

export type ProjectIndustry = (typeof PROJECT_INDUSTRIES)[number];

export const SOFTWARE_CATEGORIES = [
  "saas",
  "internal_tool",
  "mobile",
  "ecommerce",
  "platform",
  "other",
] as const;

export type SoftwareCategory = (typeof SOFTWARE_CATEGORIES)[number];

export const PROJECT_MATURITIES = ["idea", "mvp", "production", "mature"] as const;

export type ProjectMaturity = (typeof PROJECT_MATURITIES)[number];

export type ProjectBriefInput = {
  industry: ProjectIndustry | "";
  softwareCategory: SoftwareCategory | "";
  businessObjective: string;
  targetUsers: string;
  coreFunctionality: string;
  technologyStack: string;
  maturity: ProjectMaturity | "";
  criticalWorkflows: string;
  securityConsiderations: string;
};

export type StoredProjectBrief = ProjectBriefInput & {
  projectId: string;
  organizationName: string;
  projectName: string;
  projectDescription: string | null;
  updatedAt: string;
};

export type BriefFieldOrigin = "provided" | "derived";

export type ProjectBriefSection = {
  id: string;
  title: string;
  body: string;
  origin: BriefFieldOrigin;
};

export const EMPTY_PROJECT_BRIEF: ProjectBriefInput = {
  industry: "",
  softwareCategory: "",
  businessObjective: "",
  targetUsers: "",
  coreFunctionality: "",
  technologyStack: "",
  maturity: "",
  criticalWorkflows: "",
  securityConsiderations: "",
};

function present(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeBriefInput(input: ProjectBriefInput): ProjectBriefInput {
  return {
    industry: input.industry,
    softwareCategory: input.softwareCategory,
    businessObjective: input.businessObjective.trim(),
    targetUsers: input.targetUsers.trim(),
    coreFunctionality: input.coreFunctionality.trim(),
    technologyStack: input.technologyStack.trim(),
    maturity: input.maturity,
    criticalWorkflows: input.criticalWorkflows.trim(),
    securityConsiderations: input.securityConsiderations.trim(),
  };
}

export function briefHasContent(input: ProjectBriefInput): boolean {
  const normalized = normalizeBriefInput(input);
  return Boolean(
    normalized.industry ||
      normalized.softwareCategory ||
      normalized.businessObjective ||
      normalized.targetUsers ||
      normalized.coreFunctionality ||
      normalized.technologyStack ||
      normalized.maturity ||
      normalized.criticalWorkflows ||
      normalized.securityConsiderations,
  );
}

export type BriefEvidence = {
  repositoryStatus: string;
  analysisStatus: string;
  knownRisks: string[];
  developmentPriorities: string[];
};

export function assembleProjectBrief(input: {
  brief: StoredProjectBrief;
  evidence: BriefEvidence;
}): ProjectBriefSection[] {
  const { brief, evidence } = input;
  const provided = (title: string, id: string, value: string | null): ProjectBriefSection | null => {
    const body = present(value);
    if (!body) {
      return null;
    }
    return { id, title, body, origin: "provided" };
  };

  const sections: ProjectBriefSection[] = [];
  const summaryParts = [
    present(brief.projectDescription),
    present(brief.businessObjective),
    present(brief.coreFunctionality),
  ].filter((part): part is string => part !== null);

  if (summaryParts.length > 0) {
    sections.push({
      id: "executive-summary",
      title: "Executive summary",
      body: summaryParts.join(" "),
      origin: "provided",
    });
  }

  const maybe = [
    provided("Business objective", "objective", brief.businessObjective),
    provided("Product scope", "scope", brief.coreFunctionality),
    provided("Main users", "users", brief.targetUsers),
    provided("Core workflows", "workflows", brief.criticalWorkflows),
    provided("Technology overview", "technology", brief.technologyStack),
    provided("Security and compliance", "security", brief.securityConsiderations),
    provided(
      "Industry",
      "industry",
      [brief.industry, brief.softwareCategory, brief.maturity].filter(Boolean).join(" · ") || null,
    ),
  ];
  for (const section of maybe) {
    if (section) {
      sections.push(section);
    }
  }

  sections.push({
    id: "repository-status",
    title: "Repository status",
    body: evidence.repositoryStatus,
    origin: "derived",
  });
  sections.push({
    id: "analysis-status",
    title: "Analysis status",
    body: evidence.analysisStatus,
    origin: "derived",
  });
  if (evidence.knownRisks.length > 0) {
    sections.push({
      id: "known-risks",
      title: "Known risks",
      body: evidence.knownRisks.join(" "),
      origin: "derived",
    });
  }
  if (evidence.developmentPriorities.length > 0) {
    sections.push({
      id: "priorities",
      title: "Development priorities",
      body: evidence.developmentPriorities.join(" "),
      origin: "derived",
    });
  }

  return sections;
}
