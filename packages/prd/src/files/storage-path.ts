export const PRD_STORAGE_BUCKET = "project-documents";

export function projectDocumentStoragePath(input: {
  organizationId: string;
  projectId: string;
  checksum: string;
  filename: string;
}): string {
  const safeName = input.filename.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 180);
  return `${input.organizationId}/${input.projectId}/${input.checksum}/${safeName}`;
}
