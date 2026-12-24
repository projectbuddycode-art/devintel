import { BrandMark } from "@/components/brand/logo";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { Project } from "@devintel/types";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  BoxesIcon,
  FileTextIcon,
  GitBranchIcon,
  LockIcon,
  NetworkIcon,
  ScanSearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  WorkflowIcon,
} from "lucide-react";
import Link from "next/link";

type LandingPageProps = {
  organizationName: string;
  projects: Project[];
};

const FEATURES = [
  {
    title: "Requirements intelligence",
    description: "Turn PRDs into traceable requirements, acceptance criteria, and business rules.",
    icon: FileTextIcon,
  },
  {
    title: "Repository intelligence",
    description: "Index source files, endpoints, imports, symbols, and database schema evidence.",
    icon: GitBranchIcon,
  },
  {
    title: "Architecture visibility",
    description: "Explore indexed components and relationships in an interactive evidence map.",
    icon: NetworkIcon,
  },
  {
    title: "Security and health",
    description: "Review static findings, source evidence, business impact, and unresolved limitations.",
    icon: ShieldCheckIcon,
  },
  {
    title: "Controlled remediation",
    description: "Generate patches, run available verification, and require approval before GitHub delivery.",
    icon: WorkflowIcon,
  },
  {
    title: "Grounded Copilot",
    description: "Answer project questions from retrieved evidence instead of inventing project state.",
    icon: SparklesIcon,
  },
] as const;

export function LandingPage({ organizationName, projects }: LandingPageProps) {
  return (
    <div className="max-w-full overflow-x-hidden">
      <section className="relative isolate overflow-hidden border-b bg-[#f7f9fc]">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_45%_at_50%_-10%,oklch(0.92_0.06_252),transparent)]" />
        <div className="mx-auto grid min-h-[680px] max-w-7xl items-center gap-12 px-4 py-16 md:px-8 lg:grid-cols-[0.92fr_1.08fr] lg:py-20">
          <div className="max-w-xl">
          <Badge variant="secondary" className="gap-2 border-primary/10 bg-white px-3 py-1.5 shadow-sm">
            <ScanSearchIcon className="size-3.5" />
            Software intelligence, grounded in evidence
          </Badge>
          <h1 className="mt-6 max-w-full font-heading text-4xl font-semibold leading-[1.02] tracking-tight text-[#0d1b33] text-balance sm:text-5xl md:text-6xl">
            Know what your software actually delivers.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#526178]">
            DevIntel connects your business requirements with real software implementation, helping
            founders and engineering teams understand what works, what is missing, what creates risk
            and what needs attention.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="#platform" className={cn(buttonVariants({ size: "lg" }))}>
              Explore the platform
              <ArrowRightIcon className="size-4" />
            </Link>
            <Link href={PATHS.demo} className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
              Book a demo
            </Link>
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs text-[#65738a]">
            <BadgeCheckIcon className="size-4 text-primary" />
            Findings and reports are derived from stored project evidence, not invented scores.
          </p>
          </div>

          <Card className="mx-auto mt-12 max-w-5xl overflow-hidden rounded-t-xl rounded-b-none border-b-0 text-left shadow-[0_24px_70px_-32px_rgba(15,35,75,0.35)] md:mt-16">
            <div className="flex items-center gap-1.5 border-b px-4 py-3">
              <span className="size-2 rounded-full bg-border" />
              <span className="size-2 rounded-full bg-border" />
              <span className="size-2 rounded-full bg-border" />
              <span className="ml-3 h-5 w-40 rounded-md bg-muted/70" />
            </div>
            <div className="grid min-h-72 grid-cols-[0_1fr] md:grid-cols-[12rem_1fr]">
              <aside className="hidden border-r p-3 md:block">
                <div className="mb-4 flex items-center gap-2 px-2"><BrandMark /><span className="text-xs font-semibold">DevIntel</span></div>
                {["Overview", "Projects", "Findings", "Approvals", "Reports"].map((item, index) => (
                  <div key={item} className={cn("mb-1 rounded-md px-2.5 py-2 text-xs", index === 0 ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>{item}</div>
                ))}
              </aside>
              <div className="p-4 md:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-medium uppercase text-muted-foreground">{organizationName}</p>
                    <h2 className="mt-1 font-heading text-lg font-semibold md:text-xl">Organization overview</h2>
                  </div>
                  <Badge variant="outline">Evidence-backed</Badge>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {["Assessment", "Repository", "Requirements", "Remediation"].map((label) => (
                    <div key={label} className="min-h-20 rounded-lg border bg-background p-3">
                      <p className="text-[10px] text-muted-foreground">{label}</p>
                      <p className="mt-3 text-xs font-medium">Not yet assessed</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 rounded-lg border bg-background p-3">
                  <p className="text-xs font-medium">Workspace projects</p>
                  {projects.length === 0 ? (
                    <p className="py-10 text-center text-xs text-muted-foreground">No projects in the catalog</p>
                  ) : (
                    <ul className="mt-2 divide-y">
                      {projects.slice(0, 3).map((project) => (
                        <li key={project.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                          <span className="truncate">{project.name}</span>
                          <ProjectStatusBadge status={project.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </div>
      </section>

      <section id="platform" className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
            <div className="lg:sticky lg:top-28">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">The problem</p>
              <h2 className="mt-4 font-heading text-4xl font-semibold leading-tight tracking-tight text-[#0d1b33] md:text-5xl">
                Your software may be working. Is it doing what the business needs?
              </h2>
            </div>
            <div className="grid gap-px overflow-hidden rounded-lg border border-[#dde4ef] bg-[#dde4ef] md:grid-cols-2">
              {[
                ["Requirements drift", "Product intent becomes disconnected from what teams actually ship."],
                ["Hidden delivery gaps", "Founders cannot easily see which requirements remain missing or partial."],
                ["Architecture blind spots", "Dependencies and implementation relationships become difficult to understand."],
                ["Late technical risk", "Security, quality and reliability concerns appear after decisions are made."],
              ].map(([title, detail]) => (
                <article key={title} className="min-h-48 bg-white p-7">
                  <p className="font-heading text-lg font-semibold text-[#0d1b33]">{title}</p>
                  <p className="mt-3 max-w-sm text-sm leading-7 text-[#65738a]">{detail}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="bg-[#0d1b33] text-white">
        <div className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-24">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8eb9ff]">How DevIntel works</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
              One intelligence layer between business intent and software execution.
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-[#bac7da]">
              Business requirements → Project understanding → Repository analysis → Implementation evidence → Findings → Verification → Approval.
            </p>
          </div>
          <div className="mt-12 grid gap-px overflow-hidden rounded-lg border border-white/10 bg-white/10 md:grid-cols-2 lg:grid-cols-3">
            {[
              ["01", "Understand", "Ingest PRDs and specifications. Extract objectives, requirements, acceptance criteria, workflows, dependencies and ambiguities."],
              ["02", "Connect", "Associate GitHub repositories and identify source structure, files, dependencies, APIs and data models."],
              ["03", "Analyse", "Compare approved requirements against implementation evidence and identify implemented, partial, missing, conflicting or unverified work."],
              ["04", "Detect", "Surface relevant security, quality, dependency, architecture, reliability and performance risks."],
              ["05", "Verify", "Generate proposed corrections and test them in an isolated workflow with explicit limitations."],
              ["06", "Approve", "Present the exact patch and evidence for human approval before authorized GitHub operations."],
            ].map(([number, title, detail]) => (
              <article key={number} className="min-h-64 bg-[#101f38] p-7">
                <span className="font-mono text-xs text-[#8eb9ff]">{number}</span>
                <h3 className="mt-8 font-heading text-2xl font-semibold text-white">{title}</h3>
                <p className="mt-4 text-sm leading-7 text-[#bac7da]">{detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="capabilities" className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-24">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Platform capabilities</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold leading-tight tracking-tight text-[#0d1b33] md:text-5xl">
              From requirement traceability to controlled delivery.
            </h2>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card key={feature.title} className="border-[#dfe5ef] shadow-none">
                  <CardHeader>
                    <div className="flex size-11 items-center justify-center rounded-lg bg-[#edf4ff] text-primary">
                      <Icon className="size-5" />
                    </div>
                    <CardTitle className="mt-3 text-lg">{feature.title}</CardTitle>
                    <CardDescription className="leading-7">{feature.description}</CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section id="why" className="border-y bg-card">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 md:px-6 md:py-24 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Why DevIntel</p>
            <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight md:text-4xl">
              Less dashboard theatre. More traceable engineering decisions.
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="border-l-2 border-primary pl-5">
              <BadgeCheckIcon className="size-5 text-primary" />
              <h3 className="mt-3 font-heading font-semibold">Evidence stays visible</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Findings link to source records, files, symbols, and analysis limitations.</p>
            </div>
            <div className="border-l-2 border-primary pl-5">
              <LockIcon className="size-5 text-primary" />
              <h3 className="mt-3 font-heading font-semibold">Control stays explicit</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Sensitive remediations follow approval policies before GitHub delivery.</p>
            </div>
            <div className="border-l-2 border-primary pl-5">
              <BoxesIcon className="size-5 text-primary" />
              <h3 className="mt-3 font-heading font-semibold">Product context is retained</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Project briefs distinguish user facts from derived repository and analysis status.</p>
            </div>
            <div className="border-l-2 border-primary pl-5">
              <ScanSearchIcon className="size-5 text-primary" />
              <h3 className="mt-3 font-heading font-semibold">Unknown stays unknown</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Empty states and limitations replace fabricated scores and findings.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y bg-[#f7f9fc]">
        <div className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-24">
          <div className="grid gap-12 lg:grid-cols-2">
            <article className="rounded-xl border bg-white p-8 shadow-[0_20px_50px_-35px_rgba(20,43,86,0.35)]">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">For founders and business leaders</p>
              <h2 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#0d1b33]">
                Understand delivery without reading source code.
              </h2>
              <ul className="mt-6 space-y-4 text-sm text-[#526178]">
                {["See what has actually been delivered", "Identify business-critical implementation gaps", "Understand technical risk in plain English", "Improve software investment and accountability decisions"].map((item) => (
                  <li key={item} className="flex items-start gap-3"><BadgeCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />{item}</li>
                ))}
              </ul>
            </article>
            <article className="rounded-xl bg-[#14284a] p-8 text-white shadow-[0_20px_50px_-35px_rgba(20,43,86,0.55)]">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8eb9ff]">For CTOs and engineering teams</p>
              <h2 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-white">
                Keep requirements, evidence and remediation connected.
              </h2>
              <ul className="mt-6 space-y-4 text-sm text-[#c1cddd]">
                {["Requirement-to-code traceability", "Repository-level source evidence", "Architecture and dependency visibility", "Verification and approval history"].map((item) => (
                  <li key={item} className="flex items-start gap-3"><BadgeCheckIcon className="mt-0.5 size-4 shrink-0 text-[#8eb9ff]" />{item}</li>
                ))}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section id="security" className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Security and governance</p>
              <h2 className="mt-4 font-heading text-4xl font-semibold leading-tight tracking-tight text-[#0d1b33] md:text-5xl">
                Control is part of the intelligence layer.
              </h2>
            </div>
            <p className="max-w-xl text-base leading-8 text-[#65738a]">
              Intended safeguards include GitHub App integration, organization and project isolation,
              server-side secret handling, approval-controlled repository changes, audit trails and
              evidence-backed reports. Formal certification status is not claimed.
            </p>
          </div>
          <div className="mt-10 grid gap-px overflow-hidden rounded-lg border bg-[#dde4ef] md:grid-cols-3">
            {["GitHub App access", "Organization isolation", "Server-side secrets", "Approval-controlled changes", "Recorded audit activity", "Traceable reports"].map((item) => (
              <div key={item} className="flex min-h-24 items-center gap-3 bg-white px-6 text-sm font-medium text-[#20314d]"><LockIcon className="size-4 text-primary" />{item}</div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y bg-[#f7f9fc]">
        <div className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Who should use DevIntel</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold tracking-tight text-[#0d1b33]">Built around how software organizations operate.</h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {[
              ["SaaS companies", "Manage ongoing product delivery against critical workflows."],
              ["Startups", "Gain visibility without creating a large governance function."],
              ["Agencies", "Provide evidence-backed delivery and technical accountability."],
              ["Enterprise teams", "Understand architecture and cross-team implementation risk."],
              ["Product leaders", "Connect business priorities to repository evidence."],
            ].map(([title, detail]) => (
              <article key={title} className="min-h-52 border-t-2 border-primary bg-white p-5">
                <h3 className="font-heading font-semibold text-[#0d1b33]">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#65738a]">{detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-4xl px-4 py-20 md:px-8 md:py-24">
          <p className="text-center text-xs font-semibold uppercase tracking-[0.16em] text-primary">Frequently asked</p>
          <h2 className="mt-4 text-center font-heading text-4xl font-semibold tracking-tight text-[#0d1b33]">Questions buyers ask</h2>
          <div className="mt-10 divide-y border-y">
            {[
              ["What is DevIntel?", "DevIntel is a software intelligence and governance platform that connects project requirements, repository evidence, technical findings and controlled remediation."],
              ["How does DevIntel understand requirements?", "Project context and ingested PRD or specification documents can produce proposed requirements that are reviewed and approved."],
              ["Does DevIntel connect to GitHub?", "GitHub App integration is implemented as an integration surface. Live repository operations depend on valid installation and credential configuration."],
              ["Can DevIntel identify missing implementation?", "Requirement-to-code alignment compares approved requirements with stored repository evidence and identifies implemented, partial, missing or unverified work when evidence exists."],
              ["Does DevIntel automatically modify repositories?", "No. Changes require verification and explicit approval, and authorized GitHub operations can then create branches or pull requests."],
              ["How can we request a demonstration?", "Use the demo enquiry form to prepare the details of your software organization and review the next-step message."],
            ].map(([question, answer]) => (
              <details key={question} className="group py-5">
                <summary className="cursor-pointer list-none font-heading font-semibold text-[#20314d] group-open:text-primary">{question}</summary>
                <p className="mt-3 pr-8 text-sm leading-7 text-[#65738a]">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#0d1b33]">
        <div className="mx-auto max-w-7xl px-4 py-20 text-center md:px-8 md:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8eb9ff]">Start with greater visibility</p>
          <h2 className="mx-auto mt-4 max-w-4xl font-heading text-4xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
            Build software with greater visibility, evidence and confidence.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-[#bac7da]">
            Understand what your software delivers, where risks exist and what deserves attention.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={PATHS.demo} className={cn(buttonVariants({ size: "lg" }))}>Book a demo</Link>
            <Link href={PATHS.dashboard} className="inline-flex h-10 items-center justify-center rounded-lg border border-white/20 px-4 text-sm font-medium text-white hover:bg-white/10">Explore DevIntel</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
