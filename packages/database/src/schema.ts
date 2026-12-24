export type Json =
  | string
  | number
  | boolean
  | null
  | { readonly [key: string]: Json | undefined }
  | Json[];

type IsoDateTime = string;

type Relationship = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};

type TableDef<TRow, TInsert, TUpdate> = {
  Row: TRow;
  Insert: TInsert;
  Update: TUpdate;
  Relationships: Relationship[];
};

type Defaults<T, Optional extends keyof T> = Omit<T, Optional> & Partial<Pick<T, Optional>>;

export type OrganizationRow = {
  id: string;
  name: string;
  slug: string;
  created_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type ProfileRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type MembershipRow = {
  id: string;
  organization_id: string;
  profile_id: string;
  role: "owner" | "admin" | "member" | "viewer";
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type ProjectRow = {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  description: string | null;
  status: "provisioning" | "active" | "archived";
  created_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type JobRow = {
  id: string;
  organization_id: string;
  project_id: string | null;
  kind:
    | "health.ping"
    | "prd.process"
    | "repo.sync"
    | "alignment.run"
    | "copilot.turn"
    | "health.scan"
    | "health.remediate"
    | "health.verify"
    | "health.apply";
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  payload: Json;
  result: Json | null;
  error: string | null;
  attempts: number;
  available_at: IsoDateTime;
  started_at: IsoDateTime | null;
  completed_at: IsoDateTime | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type RepositoryRow = {
  id: string;
  organization_id: string;
  project_id: string;
  provider: "github";
  external_id: string;
  full_name: string;
  owner: string | null;
  name: string | null;
  default_branch: string | null;
  installation_id: string | null;
  html_url: string | null;
  description: string | null;
  language: string | null;
  is_private: boolean | null;
  last_synced_sha: string | null;
  last_synced_at: IsoDateTime | null;
  last_sync_error: string | null;
  last_sync_status: "idle" | "queued" | "running" | "succeeded" | "failed" | null;
  status: "connected" | "disconnected" | "revoked";
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type GithubInstallationRow = {
  id: string;
  organization_id: string;
  github_installation_id: string;
  account_login: string;
  account_type: "User" | "Organization";
  repository_selection: "all" | "selected" | null;
  github_created_at: IsoDateTime | null;
  disconnected_at: IsoDateTime | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type GithubWebhookDeliveryRow = {
  delivery_id: string;
  event: string;
  action: string | null;
  installation_id: string | null;
  payload_hash: string;
  status: "received" | "processed" | "ignored" | "failed";
  error: string | null;
  received_at: IsoDateTime;
  processed_at: IsoDateTime | null;
};

export type RepositoryFileRow = {
  id: string;
  organization_id: string;
  project_id: string;
  repository_id: string;
  path: string;
  language: string | null;
  classification: "source" | "config" | "schema" | "docs" | "test" | "generated" | "ignored";
  content_hash: string;
  commit_sha: string;
  byte_size: number;
  indexed: boolean;
  skip_reason: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type RepositorySymbolRow = {
  id: string;
  organization_id: string;
  project_id: string;
  repository_id: string;
  file_id: string;
  kind: "function" | "class" | "type" | "interface" | "const" | "method";
  name: string;
  start_line: number | null;
  signature: string | null;
  created_at: IsoDateTime;
};

export type RepositoryImportRow = {
  id: string;
  organization_id: string;
  project_id: string;
  repository_id: string;
  file_id: string;
  specifier: string;
  kind: "package" | "relative";
  created_at: IsoDateTime;
};

export type RepositoryEndpointRow = {
  id: string;
  organization_id: string;
  project_id: string;
  repository_id: string;
  file_id: string;
  method: string;
  path: string;
  framework: string;
  created_at: IsoDateTime;
};

export type RepositorySchemaObjectRow = {
  id: string;
  organization_id: string;
  project_id: string;
  repository_id: string;
  file_id: string;
  kind: "table" | "enum" | "view" | "model";
  name: string;
  excerpt: string | null;
  created_at: IsoDateTime;
};

export type RepositoryEvidenceRow = {
  id: string;
  organization_id: string;
  project_id: string;
  repository_id: string;
  file_path: string;
  symbol: string | null;
  content_hash: string;
  commit_sha: string;
  kind: "file" | "symbol" | "import" | "endpoint" | "schema";
  created_at: IsoDateTime;
};

export type AlignmentFindingRow = {
  id: string;
  organization_id: string;
  project_id: string;
  analysis_run_id: string;
  requirement_id: string | null;
  requirement_ref: string;
  alignment_status: "implemented" | "partial" | "missing" | "unverified" | "conflicting";
  source: "deterministic" | "ai";
  severity: "info" | "low" | "medium" | "high" | "critical";
  title: string;
  explanation: string;
  file_path: string | null;
  symbol: string | null;
  content_hash: string | null;
  commit_sha: string | null;
  business_impact: string;
  technical_impact: string;
  confidence: number;
  recommended_correction: string;
  verification_steps: string;
  evidence: Json;
  ai_conclusion: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type AlignmentScoreRow = {
  id: string;
  organization_id: string;
  project_id: string;
  analysis_run_id: string;
  kind: "engineering_health" | "product_alignment";
  score: number | null;
  formula: string;
  coverage: Json;
  created_at: IsoDateTime;
};

export type ProjectDocumentRow = {
  id: string;
  organization_id: string;
  project_id: string;
  title: string;
  kind: "prd" | "spec" | "brief" | "other";
  current_version_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type DocumentVersionRow = {
  id: string;
  organization_id: string;
  project_id: string;
  document_id: string;
  version_number: number;
  content: string;
  checksum: string;
  original_filename: string | null;
  mime_type: string | null;
  byte_size: number | null;
  storage_path: string | null;
  source_format: "pdf" | "docx" | "txt" | "md" | "csv" | null;
  created_by: string | null;
  created_at: IsoDateTime;
};

export type ExtractionRunRow = {
  id: string;
  organization_id: string;
  project_id: string;
  document_id: string;
  document_version_id: string;
  status:
    | "queued"
    | "running"
    | "awaiting_review"
    | "approved"
    | "rejected"
    | "failed"
    | "skipped_duplicate";
  checksum: string;
  error: string | null;
  blueprint: Json;
  stats: Json;
  job_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  approved_by: string | null;
  approved_at: IsoDateTime | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type ExtractionItemRow = {
  id: string;
  organization_id: string;
  project_id: string;
  extraction_run_id: string;
  document_version_id: string;
  kind:
    | "requirement"
    | "objective"
    | "business_rule"
    | "workflow"
    | "acceptance_criterion"
    | "dependency"
    | "ambiguity"
    | "contradiction";
  provenance: "explicit" | "inferred";
  status: "proposed" | "approved" | "rejected";
  stable_key: string;
  title: string;
  statement: string;
  source_ref: string;
  quote: string | null;
  payload: Json;
  promoted_requirement_id: string | null;
  sort_order: number;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type RequirementRow = {
  id: string;
  organization_id: string;
  project_id: string;
  document_id: string | null;
  title: string;
  statement: string;
  status: "draft" | "active" | "deprecated";
  priority: "p0" | "p1" | "p2" | "p3";
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type AcceptanceCriterionRow = {
  id: string;
  organization_id: string;
  project_id: string;
  requirement_id: string;
  statement: string;
  sort_order: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type BusinessRuleRow = {
  id: string;
  organization_id: string;
  project_id: string;
  requirement_id: string | null;
  title: string;
  statement: string;
  status: "draft" | "active" | "deprecated";
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type WorkflowRow = {
  id: string;
  organization_id: string;
  project_id: string;
  name: string;
  description: string | null;
  status: "draft" | "active" | "retired";
  definition: Json;
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type ArchitectureComponentRow = {
  id: string;
  organization_id: string;
  project_id: string;
  key: string;
  name: string;
  kind: "service" | "database" | "queue" | "ui" | "external" | "other";
  description: string | null;
  metadata: Json;
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type ArchitectureEdgeRow = {
  id: string;
  organization_id: string;
  project_id: string;
  from_component_id: string;
  to_component_id: string;
  kind: "calls" | "reads" | "writes" | "publishes" | "subscribes" | "depends";
  label: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type AnalysisRunRow = {
  id: string;
  organization_id: string;
  project_id: string;
  kind: "repository" | "document" | "architecture" | "health" | "alignment";
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  trigger: "manual" | "webhook" | "schedule";
  repository_id: string | null;
  branch: string | null;
  commit_sha: string | null;
  stats: Json;
  error: string | null;
  started_at: IsoDateTime | null;
  completed_at: IsoDateTime | null;
  created_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type AnalysisRunStageRow = {
  id: string;
  organization_id: string;
  project_id: string;
  analysis_run_id: string;
  stage_id: string;
  status: "pending" | "queued" | "running" | "completed" | "failed" | "skipped" | "not_configured";
  attempt: number;
  started_at: IsoDateTime | null;
  completed_at: IsoDateTime | null;
  processed_count: number | null;
  finding_count: number | null;
  evidence_count: number | null;
  error: string | null;
  stats: Json;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type ReportRow = {
  id: string;
  organization_id: string;
  project_id: string;
  repository_id: string | null;
  analysis_run_id: string | null;
  category: string;
  title: string;
  dedupe_key: string;
  status: "queued" | "succeeded" | "failed";
  commit_sha: string | null;
  scope: Json;
  content: Json | null;
  content_ref: string | null;
  findings: Json;
  evidence: Json;
  limitations: Json;
  error: string | null;
  generated_at: IsoDateTime | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type FindingRow = {
  id: string;
  organization_id: string;
  project_id: string;
  analysis_run_id: string;
  repository_id: string | null;
  commit_sha: string | null;
  fingerprint: string | null;
  rule_id: string | null;
  severity: "info" | "low" | "medium" | "high" | "critical";
  category: string;
  title: string;
  detail: string | null;
  business_explanation: string | null;
  technical_explanation: string | null;
  confidence: number | null;
  evidence_type: string | null;
  file_path: string | null;
  start_line: number | null;
  end_line: number | null;
  symbol: string | null;
  root_cause: string | null;
  business_impact: string | null;
  operational_impact: string | null;
  recommended_correction: string | null;
  detection_source: string | null;
  first_detected_at: IsoDateTime | null;
  last_verified_at: IsoDateTime | null;
  exploitability: string | null;
  exposure: string | null;
  sensitive: boolean;
  impact_kind: string | null;
  evidence_excerpt: string | null;
  priority: number | null;
  status:
    | "new"
    | "confirmed"
    | "investigating"
    | "fix_proposed"
    | "fix_generated"
    | "verification_running"
    | "verification_failed"
    | "awaiting_approval"
    | "approved"
    | "implemented"
    | "resolved"
    | "reopened"
    | "accepted_risk";
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type HealthPatchRow = {
  id: string;
  organization_id: string;
  project_id: string;
  finding_id: string;
  patch_hash: string;
  base_commit_sha: string;
  generator: "deterministic" | "ai";
  summary: string;
  files: Json;
  side_effects: Json;
  sensitive: boolean;
  created_at: IsoDateTime;
};

export type HealthVerificationRunRow = {
  id: string;
  organization_id: string;
  project_id: string;
  finding_id: string;
  patch_id: string;
  patch_hash: string;
  status: "passed" | "failed" | "unavailable";
  environment: string;
  checks: Json;
  limitations: Json;
  created_at: IsoDateTime;
};

export type HealthApprovalReportRow = {
  id: string;
  organization_id: string;
  project_id: string;
  finding_id: string;
  patch_id: string;
  verification_id: string;
  patch_hash: string;
  body: Json;
  created_at: IsoDateTime;
};

export type HealthApprovalRow = {
  id: string;
  organization_id: string;
  project_id: string;
  finding_id: string;
  report_id: string;
  patch_hash: string;
  decision: "approved" | "rejected" | "changes_requested";
  comment: string | null;
  actor_id: string | null;
  created_at: IsoDateTime;
};

export type HealthGithubDeliveryRow = {
  id: string;
  organization_id: string;
  project_id: string;
  finding_id: string;
  patch_hash: string;
  branch: string | null;
  pull_request_number: number | null;
  pull_request_url: string | null;
  status: "pending" | "pushed" | "conflict" | "failed" | "unconfigured";
  error: string | null;
  created_at: IsoDateTime;
};

export type NotificationRow = {
  id: string;
  organization_id: string;
  project_id: string | null;
  kind: string;
  title: string;
  body: string;
  dedupe_key: string;
  read_at: IsoDateTime | null;
  created_at: IsoDateTime;
};

export type AuditEventRow = {
  id: string;
  organization_id: string;
  project_id: string | null;
  actor_id: string | null;
  action: string;
  payload: Json;
  created_at: IsoDateTime;
};

export type RequirementEvidenceRow = {
  id: string;
  organization_id: string;
  project_id: string;
  requirement_id: string;
  finding_id: string | null;
  document_version_id: string | null;
  source_kind: "document" | "finding" | "repository" | "decision";
  note: string | null;
  created_by: string | null;
  created_at: IsoDateTime;
};

export type ConversationRow = {
  id: string;
  organization_id: string;
  project_id: string;
  title: string;
  provider: "openai" | "anthropic" | "gemini" | "gateway" | "deterministic" | "unconfigured";
  model: string | null;
  source: "project" | "fixture";
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type MessageRow = {
  id: string;
  organization_id: string;
  project_id: string;
  conversation_id: string;
  author_profile_id: string | null;
  role: "user" | "system" | "assistant";
  content: string;
  payload: Json;
  provider: "openai" | "anthropic" | "gemini" | "gateway" | "deterministic" | null;
  model: string | null;
  created_at: IsoDateTime;
};

export type DecisionRow = {
  id: string;
  organization_id: string;
  project_id: string;
  title: string;
  rationale: string | null;
  status: "proposed" | "accepted" | "rejected" | "superseded";
  decided_by: string | null;
  decided_at: IsoDateTime | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type ChangeProposalRow = {
  id: string;
  organization_id: string;
  project_id: string;
  title: string;
  summary: string | null;
  status: "draft" | "open" | "accepted" | "rejected" | "applied";
  proposed_by: string | null;
  conversation_id: string | null;
  message_id: string | null;
  impact: Json;
  blueprint_changes: Json;
  applied_snapshot_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
};

export type AiUsageEventRow = {
  id: string;
  organization_id: string;
  project_id: string;
  conversation_id: string | null;
  provider: "openai" | "anthropic" | "gemini" | "gateway" | "deterministic";
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number;
  attempts: number;
  status: "succeeded" | "failed" | "timeout";
  error: string | null;
  created_at: IsoDateTime;
};

export type ProjectSnapshotRow = {
  id: string;
  organization_id: string;
  project_id: string;
  label: string;
  schema_version: number;
  payload: Json;
  created_by: string | null;
  created_at: IsoDateTime;
};

export type Database = {
  public: {
    Tables: {
      organizations: TableDef<
        OrganizationRow,
        Defaults<OrganizationRow, "id" | "created_at" | "updated_at" | "created_by">,
        Partial<OrganizationRow>
      >;
      profiles: TableDef<
        ProfileRow,
        Defaults<ProfileRow, "full_name" | "avatar_url" | "created_at" | "updated_at">,
        Partial<ProfileRow>
      >;
      memberships: TableDef<
        MembershipRow,
        Defaults<MembershipRow, "id" | "created_at" | "updated_at">,
        Partial<MembershipRow>
      >;
      projects: TableDef<
        ProjectRow,
        Defaults<
          ProjectRow,
          "id" | "description" | "status" | "created_by" | "created_at" | "updated_at"
        >,
        Partial<ProjectRow>
      >;
      jobs: TableDef<
        JobRow,
        Defaults<
          JobRow,
          | "id"
          | "project_id"
          | "payload"
          | "result"
          | "error"
          | "attempts"
          | "available_at"
          | "started_at"
          | "completed_at"
          | "created_at"
          | "updated_at"
        >,
        Partial<JobRow>
      >;
      repositories: TableDef<
        RepositoryRow,
        Defaults<
          RepositoryRow,
          | "id"
          | "default_branch"
          | "installation_id"
          | "html_url"
          | "owner"
          | "name"
          | "description"
          | "language"
          | "is_private"
          | "last_synced_sha"
          | "last_synced_at"
          | "last_sync_error"
          | "last_sync_status"
          | "status"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<RepositoryRow>
      >;
      project_documents: TableDef<
        ProjectDocumentRow,
        Defaults<
          ProjectDocumentRow,
          | "id"
          | "current_version_id"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<ProjectDocumentRow>
      >;
      document_versions: TableDef<
        DocumentVersionRow,
        Defaults<
          DocumentVersionRow,
          | "id"
          | "original_filename"
          | "mime_type"
          | "byte_size"
          | "storage_path"
          | "source_format"
          | "created_by"
          | "created_at"
        >,
        Partial<DocumentVersionRow>
      >;
      extraction_runs: TableDef<
        ExtractionRunRow,
        Defaults<
          ExtractionRunRow,
          | "id"
          | "status"
          | "error"
          | "blueprint"
          | "stats"
          | "job_id"
          | "created_by"
          | "updated_by"
          | "approved_by"
          | "approved_at"
          | "created_at"
          | "updated_at"
        >,
        Partial<ExtractionRunRow>
      >;
      extraction_items: TableDef<
        ExtractionItemRow,
        Defaults<
          ExtractionItemRow,
          | "id"
          | "status"
          | "quote"
          | "payload"
          | "promoted_requirement_id"
          | "sort_order"
          | "created_at"
          | "updated_at"
        >,
        Partial<ExtractionItemRow>
      >;
      requirements: TableDef<
        RequirementRow,
        Defaults<
          RequirementRow,
          | "id"
          | "document_id"
          | "status"
          | "priority"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<RequirementRow>
      >;
      acceptance_criteria: TableDef<
        AcceptanceCriterionRow,
        Defaults<
          AcceptanceCriterionRow,
          "id" | "sort_order" | "created_by" | "updated_by" | "created_at" | "updated_at"
        >,
        Partial<AcceptanceCriterionRow>
      >;
      business_rules: TableDef<
        BusinessRuleRow,
        Defaults<
          BusinessRuleRow,
          | "id"
          | "requirement_id"
          | "status"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<BusinessRuleRow>
      >;
      workflows: TableDef<
        WorkflowRow,
        Defaults<
          WorkflowRow,
          | "id"
          | "description"
          | "status"
          | "definition"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<WorkflowRow>
      >;
      architecture_components: TableDef<
        ArchitectureComponentRow,
        Defaults<
          ArchitectureComponentRow,
          | "id"
          | "description"
          | "metadata"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<ArchitectureComponentRow>
      >;
      architecture_edges: TableDef<
        ArchitectureEdgeRow,
        Defaults<
          ArchitectureEdgeRow,
          "id" | "label" | "created_by" | "updated_by" | "created_at" | "updated_at"
        >,
        Partial<ArchitectureEdgeRow>
      >;
      analysis_runs: TableDef<
        AnalysisRunRow,
        Defaults<
          AnalysisRunRow,
          | "id"
          | "status"
          | "stats"
          | "repository_id"
          | "branch"
          | "commit_sha"
          | "error"
          | "started_at"
          | "completed_at"
          | "created_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<AnalysisRunRow>
      >;
      analysis_run_stages: TableDef<
        AnalysisRunStageRow,
        Defaults<
          AnalysisRunStageRow,
          "id" | "status" | "attempt" | "started_at" | "completed_at" | "processed_count" | "finding_count" | "evidence_count" | "error" | "stats" | "created_at" | "updated_at"
        >,
        Partial<AnalysisRunStageRow>
      >;
      reports: TableDef<
        ReportRow,
        Defaults<
          ReportRow,
          "id" | "repository_id" | "analysis_run_id" | "commit_sha" | "scope" | "content" | "content_ref" | "findings" | "evidence" | "limitations" | "error" | "generated_at" | "created_at" | "updated_at"
        >,
        Partial<ReportRow>
      >;
      findings: TableDef<
        FindingRow,
        Defaults<
          FindingRow,
          | "id"
          | "detail"
          | "status"
          | "repository_id"
          | "commit_sha"
          | "fingerprint"
          | "rule_id"
          | "business_explanation"
          | "technical_explanation"
          | "confidence"
          | "evidence_type"
          | "file_path"
          | "start_line"
          | "end_line"
          | "symbol"
          | "root_cause"
          | "business_impact"
          | "operational_impact"
          | "recommended_correction"
          | "detection_source"
          | "first_detected_at"
          | "last_verified_at"
          | "exploitability"
          | "exposure"
          | "sensitive"
          | "impact_kind"
          | "evidence_excerpt"
          | "priority"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<FindingRow>
      >;
      requirement_evidence: TableDef<
        RequirementEvidenceRow,
        Defaults<
          RequirementEvidenceRow,
          "id" | "finding_id" | "document_version_id" | "note" | "created_by" | "created_at"
        >,
        Partial<RequirementEvidenceRow>
      >;
      conversations: TableDef<
        ConversationRow,
        Defaults<
          ConversationRow,
          | "id"
          | "provider"
          | "model"
          | "source"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<ConversationRow>
      >;
      messages: TableDef<
        MessageRow,
        Defaults<
          MessageRow,
          "id" | "author_profile_id" | "payload" | "provider" | "model" | "created_at"
        >,
        Partial<MessageRow>
      >;
      decisions: TableDef<
        DecisionRow,
        Defaults<
          DecisionRow,
          | "id"
          | "rationale"
          | "status"
          | "decided_by"
          | "decided_at"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<DecisionRow>
      >;
      change_proposals: TableDef<
        ChangeProposalRow,
        Defaults<
          ChangeProposalRow,
          | "id"
          | "summary"
          | "status"
          | "proposed_by"
          | "conversation_id"
          | "message_id"
          | "impact"
          | "blueprint_changes"
          | "applied_snapshot_id"
          | "created_by"
          | "updated_by"
          | "created_at"
          | "updated_at"
        >,
        Partial<ChangeProposalRow>
      >;
      project_snapshots: TableDef<
        ProjectSnapshotRow,
        Defaults<ProjectSnapshotRow, "id" | "schema_version" | "created_by" | "created_at">,
        Partial<ProjectSnapshotRow>
      >;
      github_installations: TableDef<
        GithubInstallationRow,
        Defaults<
          GithubInstallationRow,
          | "id"
          | "repository_selection"
          | "github_created_at"
          | "disconnected_at"
          | "created_at"
          | "updated_at"
        >,
        Partial<GithubInstallationRow>
      >;
      github_webhook_deliveries: TableDef<
        GithubWebhookDeliveryRow,
        Defaults<
          GithubWebhookDeliveryRow,
          "action" | "installation_id" | "status" | "error" | "received_at" | "processed_at"
        >,
        Partial<GithubWebhookDeliveryRow>
      >;
      repository_files: TableDef<
        RepositoryFileRow,
        Defaults<
          RepositoryFileRow,
          "id" | "language" | "byte_size" | "indexed" | "skip_reason" | "created_at" | "updated_at"
        >,
        Partial<RepositoryFileRow>
      >;
      repository_symbols: TableDef<
        RepositorySymbolRow,
        Defaults<RepositorySymbolRow, "id" | "start_line" | "signature" | "created_at">,
        Partial<RepositorySymbolRow>
      >;
      repository_imports: TableDef<
        RepositoryImportRow,
        Defaults<RepositoryImportRow, "id" | "created_at">,
        Partial<RepositoryImportRow>
      >;
      repository_endpoints: TableDef<
        RepositoryEndpointRow,
        Defaults<RepositoryEndpointRow, "id" | "created_at">,
        Partial<RepositoryEndpointRow>
      >;
      repository_schema_objects: TableDef<
        RepositorySchemaObjectRow,
        Defaults<RepositorySchemaObjectRow, "id" | "excerpt" | "created_at">,
        Partial<RepositorySchemaObjectRow>
      >;
      repository_evidence: TableDef<
        RepositoryEvidenceRow,
        Defaults<RepositoryEvidenceRow, "id" | "symbol" | "created_at">,
        Partial<RepositoryEvidenceRow>
      >;
      alignment_findings: TableDef<
        AlignmentFindingRow,
        Defaults<
          AlignmentFindingRow,
          | "id"
          | "requirement_id"
          | "file_path"
          | "symbol"
          | "content_hash"
          | "commit_sha"
          | "evidence"
          | "ai_conclusion"
          | "created_at"
          | "updated_at"
        >,
        Partial<AlignmentFindingRow>
      >;
      alignment_scores: TableDef<
        AlignmentScoreRow,
        Defaults<AlignmentScoreRow, "id" | "score" | "coverage" | "created_at">,
        Partial<AlignmentScoreRow>
      >;
      ai_usage_events: TableDef<
        AiUsageEventRow,
        Defaults<
          AiUsageEventRow,
          | "id"
          | "conversation_id"
          | "model"
          | "input_tokens"
          | "output_tokens"
          | "latency_ms"
          | "attempts"
          | "error"
          | "created_at"
        >,
        Partial<AiUsageEventRow>
      >;
      health_patches: TableDef<
        HealthPatchRow,
        Defaults<HealthPatchRow, "id" | "side_effects" | "sensitive" | "created_at">,
        Partial<HealthPatchRow>
      >;
      health_verification_runs: TableDef<
        HealthVerificationRunRow,
        Defaults<HealthVerificationRunRow, "id" | "limitations" | "created_at">,
        Partial<HealthVerificationRunRow>
      >;
      health_approval_reports: TableDef<
        HealthApprovalReportRow,
        Defaults<HealthApprovalReportRow, "id" | "created_at">,
        Partial<HealthApprovalReportRow>
      >;
      health_approvals: TableDef<
        HealthApprovalRow,
        Defaults<HealthApprovalRow, "id" | "comment" | "actor_id" | "created_at">,
        Partial<HealthApprovalRow>
      >;
      health_github_deliveries: TableDef<
        HealthGithubDeliveryRow,
        Defaults<
          HealthGithubDeliveryRow,
          "id" | "branch" | "pull_request_number" | "pull_request_url" | "error" | "created_at"
        >,
        Partial<HealthGithubDeliveryRow>
      >;
      notifications: TableDef<
        NotificationRow,
        Defaults<NotificationRow, "id" | "project_id" | "read_at" | "created_at">,
        Partial<NotificationRow>
      >;
      audit_events: TableDef<
        AuditEventRow,
        Defaults<AuditEventRow, "id" | "project_id" | "actor_id" | "payload" | "created_at">,
        Partial<AuditEventRow>
      >;
    };
    Views: Record<string, never>;
    Functions: {
      current_profile_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      is_org_member: {
        Args: { p_organization_id: string };
        Returns: boolean;
      };
      org_role: {
        Args: { p_organization_id: string };
        Returns: string;
      };
      has_org_role: {
        Args: { p_organization_id: string; p_roles: string[] };
        Returns: boolean;
      };
      can_write_org: {
        Args: { p_organization_id: string };
        Returns: boolean;
      };
      can_admin_org: {
        Args: { p_organization_id: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
