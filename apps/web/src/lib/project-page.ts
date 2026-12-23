import { getProjectById } from "@/lib/workspace";
import type { Project } from "@devintel/types";
import { notFound } from "next/navigation";
import { connection } from "next/server";

export async function requireProject(projectId: string): Promise<Project> {
  // Cache Components prerenders [projectId] from generateStaticParams.
  // Runtime catalog mutations (create project, ingest) are request-bound.
  await connection();
  const project = getProjectById(projectId);
  if (!project) {
    notFound();
  }
  return project;
}
