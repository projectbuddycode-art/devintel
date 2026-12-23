import { LandingPage } from "@/components/marketing/landing-page";
import { loadWorkspace } from "@/lib/workspace-load";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Software intelligence and engineering governance",
  description:
    "DevIntel connects business requirements with repository evidence, engineering risk, verification and controlled remediation.",
  alternates: { canonical: "https://devintel.app/" },
  openGraph: {
    title: "DevIntel | Software intelligence and engineering governance",
    description:
      "Understand what software delivers, what is missing and what needs approval.",
    type: "website",
    url: "https://devintel.app/",
  },
};

export default async function HomePage() {
  const workspace = await loadWorkspace();
  return (
    <LandingPage organizationName={workspace.organization.name} projects={workspace.projects} />
  );
}
