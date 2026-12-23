export {
  createAiGateway,
  readAiGatewayEnv,
  type AiGateway,
  type AiGatewayEnv,
  type StructuredCompletion,
} from "./ai/gateway";
export { buildBlueprint, firstParagraph } from "./extract/blueprint";
export {
  detectAmbiguitiesAndContradictions,
  extractExplicitItems,
} from "./extract/explicit";
export {
  findDuplicateChecksum,
  processDocument,
  processExtractedText,
  type ProcessDocumentFailure,
  type ProcessDocumentInput,
  type ProcessDocumentResult,
  type ProcessDocumentSuccess,
  type ProcessExtractedTextInput,
} from "./extract/process";
export {
  promoteApprovedItems,
  promotionDecisionSchema,
  type PromotedKnowledge,
  type PromotionDecision,
} from "./extract/promote";
export { extractText, type TextExtractionResult } from "./files/extract-text";
export { PRD_QUEUE_NAME, type PrdQueueJob } from "./queue";
export { hashFileBytes } from "./files/hash";
export { PRD_STORAGE_BUCKET, projectDocumentStoragePath } from "./files/storage-path";
export {
  detectSourceFormat,
  validateUpload,
  type FileValidationResult,
} from "./files/validate";
export {
  EXTRACTION_ITEM_KINDS,
  EXTRACTION_RUN_STATUSES,
  MAX_UPLOAD_BYTES,
  PROVENANCE_KINDS,
  SOURCE_FORMATS,
  aiExtractionSchema,
  extractionItemSchema,
  extractionStatsSchema,
  projectBlueprintSchema,
  type AiExtraction,
  type ExtractionItemDraft,
  type ExtractionItemKind,
  type ExtractionRunStatus,
  type ExtractionStats,
  type ProjectBlueprint,
  type Provenance,
  type SourceFormat,
} from "./schemas";
