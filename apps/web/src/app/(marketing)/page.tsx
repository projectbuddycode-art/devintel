import { LandingPageHyperspeed } from "@/components/marketing/landing-page-hyperspeed";
import { loadWorkspace } from "@/lib/workspace-load";
import type { Metadata } from "next";
import { Suspense } from "react";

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

export default function HomePage() {
  return (
    <Suspense fallback={<HomePageFallback />}>
      <HomePageContent />
    </Suspense>
  );
}

async function HomePageContent() {
  const workspace = await loadWorkspace();
  return (
    <LandingPageHyperspeed organizationName={workspace.organization.name} projects={workspace.projects} />
  );
}

function HomePageFallback() {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#f7f9fc]" aria-busy="true">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8" role="status">
        <div className="h-5 w-56 animate-pulse rounded bg-muted" />
        <div className="mt-6 h-14 max-w-2xl animate-pulse rounded bg-muted" />
        <div className="mt-4 h-20 max-w-xl animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
