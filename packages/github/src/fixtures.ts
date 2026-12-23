import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { classifyPath } from "./classify/files";
import { hashContent, type SourceFile } from "./sync/analyze";

const fixturesRoot = join(dirname(fileURLToPath(import.meta.url)), "../fixtures/sample-service");

export const SAMPLE_SERVICE_FULL_NAME = "northstar-labs/checkout-edge";

export async function loadSampleServiceFiles(): Promise<SourceFile[]> {
  return loadFilesFromDirectory(fixturesRoot);
}

export async function loadFilesFromDirectory(root: string): Promise<SourceFile[]> {
  const files: SourceFile[] = [];
  await walk(root, root, files);
  return files;
}

export function sampleServiceCommitSha(files: readonly SourceFile[]): string {
  const fingerprint = files
    .map((file) => `${file.path}:${hashContent(file.content)}`)
    .sort()
    .join("|");
  return hashContent(fingerprint).slice(0, 40);
}

async function walk(root: string, directory: string, files: SourceFile[]): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    const path = relative(root, fullPath).replaceAll("\\", "/");
    if (entry.isDirectory()) {
      if (classifyPath(`${path}/placeholder`).skip) {
        files.push({ path: `${path}/skipped`, content: "" });
        continue;
      }
      await walk(root, fullPath, files);
      continue;
    }
    const info = await stat(fullPath);
    if (!info.isFile()) {
      continue;
    }
    const classified = classifyPath(path, info.size);
    if (classified.skip) {
      files.push({ path, content: "" });
      continue;
    }
    const content = await readFile(fullPath, "utf8");
    files.push({ path, content });
  }
}
