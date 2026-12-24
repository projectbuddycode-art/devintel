"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { Project } from "@devintel/types";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  GitBranchIcon,
  LockKeyholeIcon,
  NetworkIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { BrandMark } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";

const Hyperspeed = dynamic(() => import("./hyperspeed").then((module) => module.Hyperspeed), {
  ssr: false,
  loading: () => <div className="hyperspeed-static-fallback absolute inset-0" aria-hidden="true" />,
});

const WORKFLOW = [
  ["01", "Understand", "Ingest PRDs and understand business requirements."],
  ["02", "Connect", "Connect GitHub repositories and discover project structure."],
  ["03", "Analyse", "Map requirements to code, architecture and implementation."],
  ["04", "Detect", "Identify security, quality, reliability and alignment risks."],
  ["05", "Verify", "Generate proposed fixes and run available verification."],
  ["06", "Approve", "Review evidence and authorize approved changes."],
] as const;

const USE_CASES = [
  ["New product development", "Keep requirements and implementation aligned as the product evolves."],
  ["Existing codebase assessment", "Understand an established repository through indexed evidence."],
  ["Engineering health reviews", "Organize findings and verification across recurring reviews."],
  ["PRD-to-code alignment", "Trace approved requirements against real implementation evidence."],
  ["AI-generated code verification", "Record test and verification results before changes are approved."],
  ["Technical due diligence", "Build a traceable view of project scope, risk and remaining uncertainty."],
] as const;

const FAQS = [
  ["What is DevIntel?", "DevIntel is a software intelligence and governance platform that connects approved requirements, repository evidence, findings, verification and controlled remediation."],
  ["How does GitHub integration work?", "A GitHub App installation associates repositories with projects. Repository access and live operations require valid installation credentials and applicable configuration."],
  ["Can DevIntel understand an existing codebase?", "DevIntel can index repository files and analyze stored source structure. The depth and accuracy of results depend on the repository evidence that is available."],
  ["How does requirements alignment work?", "Approved PRD requirements are compared with indexed repository evidence to describe implemented, partial, missing or unverified coverage."],
  ["Can DevIntel generate code fixes?", "The implementation can generate proposed patches for relevant findings and run available verification. Generated fixes remain subject to review and approval."],
  ["Does DevIntel push changes automatically?", "No. Repository changes require explicit authorization. When available, authorized GitHub operations can create branches or pull requests."],
  ["Which AI providers are supported?", "The platform contains provider abstractions and configuration. Live AI behavior depends on configured credentials and provider availability; local analysis can continue through fixtures and stored evidence."],
] as const;

export function LandingPageHyperspeed({ organizationName, projects }: { organizationName: string; projects: Project[] }) {
  return (
    <div className="max-w-full overflow-x-hidden">
      <section className="relative isolate min-h-[680px] overflow-hidden bg-[#07111f] text-white md:min-h-[720px]">
        <Hyperspeed />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(7,17,31,0.98)_0%,rgba(7,17,31,0.84)_44%,rgba(7,17,31,0.18)_78%,rgba(7,17,31,0.5)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#07111f] to-transparent" />

        <div className="relative mx-auto flex min-h-[680px] max-w-7xl items-center px-5 py-16 md:min-h-[720px] md:px-8">
          <div className="max-w-[680px]">
            <p className="font-mono text-[11px] font-semibold uppercase text-[#78c8ff] md:text-xs">
              Software Intelligence &amp; Engineering Governance
            </p>
            <h1 className="mt-6 max-w-[620px] font-heading text-[3.15rem] font-semibold leading-[0.98] text-white sm:text-[4.25rem] lg:text-[5.25rem]">
              Understand Your Software.<br />Control What Happens Next.
            </h1>
            <p className="mt-7 max-w-[590px] text-base leading-7 text-[#c1cddd] md:text-lg md:leading-8">
              DevIntel connects business requirements to real code, identifies engineering risks, and verifies proposed fixes - giving teams complete visibility from product intent to implementation.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={PATHS.demo} className={cn(buttonVariants({ size: "lg" }), "h-12 bg-[#367cff] px-6 text-white hover:bg-[#4b8aff]")}>
                Book a Demo
                <ArrowRightIcon className="size-4" />
              </Link>
              <Link href="#platform" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 border-white/20 bg-white/[0.04] px-6 text-white hover:bg-white/10 hover:text-white")}>
                Explore the Platform
              </Link>
            </div>
            <p className="mt-5 text-xs leading-5 text-[#95a8c3]">
              Built for founders, engineering leaders and teams building software that matters.
            </p>
          </div>
        </div>
      </section>

      <section id="platform" className="bg-[#f7f9fc]">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:px-8 md:py-28 lg:grid-cols-[0.78fr_1.22fr] lg:items-start">
          <div className="lg:sticky lg:top-28">
            <p className="text-xs font-semibold uppercase text-[#2e63c6]">The problem</p>
            <h2 className="mt-4 max-w-xl font-heading text-4xl font-semibold leading-[1.08] text-[#0d1b33] md:text-5xl">
              Software moves fast. Understanding it shouldn&apos;t be difficult.
            </h2>
          </div>
          <div className="grid border-y border-[#dce4ef] md:grid-cols-2">
            {[
              ["Requirements drift", "Requirements become disconnected from implementation as products and teams evolve."],
              ["Architectural blind spots", "Teams lose visibility into dependencies and engineering decisions."],
              ["Hidden technical risk", "Security, reliability and quality risks remain difficult to prioritize."],
              ["Unverified AI changes", "AI-generated changes are difficult to verify against source evidence."],
              ["Limited delivery clarity", "Founders struggle to understand engineering progress in plain language."],
            ].map(([title, detail], index) => (
              <article key={title} className={cn("min-h-44 px-2 py-7 md:px-7", index % 2 === 0 ? "md:border-r border-[#dce4ef]" : "", index > 1 ? "border-t border-[#dce4ef]" : "")}>
                <p className="font-heading text-lg font-semibold text-[#17304f]">{title}</p>
                <p className="mt-3 max-w-sm text-sm leading-7 text-[#617087]">{detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="bg-[#091727] text-white">
        <div className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase text-[#78c8ff]">The DevIntel workflow</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold leading-[1.08] text-white md:text-5xl">
              From business intent to verified implementation.
            </h2>
          </div>
          <div className="mt-14 grid border-l border-t border-white/10 md:grid-cols-2 lg:grid-cols-3">
            {WORKFLOW.map(([number, title, detail]) => (
              <article key={number} className="min-h-56 border-b border-r border-white/10 p-7">
                <span className="font-mono text-xs text-[#78c8ff]">{number}</span>
                <h3 className="mt-9 font-heading text-2xl font-semibold text-white">{title}</h3>
                <p className="mt-3 text-sm leading-7 text-[#afbdd0]">{detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="capabilities" className="bg-white">
        <div className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase text-[#2e63c6]">Product showcase</p>
              <h2 className="mt-4 font-heading text-4xl font-semibold leading-[1.08] text-[#0d1b33] md:text-5xl">
                One intelligence layer for your entire software project.
              </h2>
              <p className="mt-5 max-w-xl text-base leading-8 text-[#617087]">
                Move from approved project context to repository evidence, implementation gaps and controlled remediation without losing the original source of truth.
              </p>
              <div className="mt-7 grid gap-3 text-sm text-[#253a58]">
                {["Project understanding", "Repository intelligence", "Requirements alignment", "Security and code health", "Findings and remediation", "Verification reports", "Approval and audit history"].map((item) => (
                  <div key={item} className="flex items-center gap-3"><BadgeCheckIcon className="size-4 text-[#367cff]" /><span>{item}</span></div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden border border-[#dbe3ef] bg-[#f8fafc] shadow-[0_24px_70px_-42px_rgba(19,45,83,0.55)]">
              <div className="flex h-11 items-center gap-1.5 border-b border-[#dbe3ef] bg-white px-4">
                <span className="size-2 rounded-full bg-[#ccd6e4]" />
                <span className="size-2 rounded-full bg-[#ccd6e4]" />
                <span className="size-2 rounded-full bg-[#ccd6e4]" />
                <span className="ml-3 h-5 w-32 bg-[#edf2f8]" />
              </div>
              <div className="grid min-h-[410px] md:grid-cols-[150px_1fr]">
                <aside className="hidden border-r border-[#dbe3ef] bg-white p-4 md:block">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1b3353]"><BrandMark />DevIntel</div>
                  {["Projects", "Repository", "Requirements", "Findings", "Reports"].map((item, index) => (
                    <div key={item} className={cn("mt-2 px-2 py-2 text-xs", index === 0 ? "bg-[#edf4ff] text-[#244fa1]" : "text-[#718097]")}>{item}</div>
                  ))}
                </aside>
                <div className="p-5 md:p-7">
                  <p className="text-[10px] font-semibold uppercase text-[#718097]">{organizationName}</p>
                  <h3 className="mt-1 font-heading text-xl font-semibold text-[#132743]">Project workspace</h3>
                  {projects.length > 0 ? (
                    <div className="mt-5 divide-y border-y border-[#dbe3ef] bg-white">
                      {projects.slice(0, 4).map((project) => (
                        <Link key={project.id} href={`/projects/${project.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-[#1c3658] hover:bg-[#f4f7fb]">
                          <span className="truncate font-medium">{project.name}</span>
                          <span className="shrink-0 text-xs capitalize text-[#718097]">{project.status}</span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-5 border-y border-[#dbe3ef] bg-white px-4 py-10 text-center text-sm text-[#718097]">No projects in the catalog</div>
                  )}
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    {[{ icon: GitBranchIcon, label: "Repository evidence" }, { icon: NetworkIcon, label: "Architecture" }, { icon: ShieldCheckIcon, label: "Findings" }].map(({ icon: Icon, label }) => (
                      <div key={label} className="border border-[#dbe3ef] bg-white p-4">
                        <Icon className="size-4 text-[#367cff]" />
                        <p className="mt-3 text-xs font-medium text-[#253a58]">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="audiences" className="border-y border-[#dfe6ef] bg-[#f7f9fc]">
        <div className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase text-[#2e63c6]">Built for decision-makers</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold leading-[1.08] text-[#0d1b33] md:text-5xl">The right evidence for every side of the table.</h2>
          </div>
          <div className="mt-12 grid border border-[#dbe3ef] md:grid-cols-2">
            <article className="bg-white p-7 md:p-9">
              <p className="text-xs font-semibold uppercase text-[#2e63c6]">For founders</p>
              <h3 className="mt-4 font-heading text-2xl font-semibold text-[#132743]">Understand progress without decoding delivery.</h3>
              <ul className="mt-7 space-y-4 text-sm leading-7 text-[#617087]">
                {["Understand engineering progress in plain English.", "See risks before they become expensive problems.", "Know what is implemented and what remains unverified.", "Review evidence before approving changes."].map((item) => (
                  <li key={item} className="flex gap-3"><BadgeCheckIcon className="mt-1 size-4 shrink-0 text-[#367cff]" />{item}</li>
                ))}
              </ul>
            </article>
            <article className="border-t border-[#dbe3ef] bg-[#102844] p-7 text-white md:border-l md:border-t-0 md:p-9">
              <p className="text-xs font-semibold uppercase text-[#78c8ff]">For engineering teams</p>
              <h3 className="mt-4 font-heading text-2xl font-semibold text-white">Trace work from architecture to evidence.</h3>
              <ul className="mt-7 space-y-4 text-sm leading-7 text-[#c1ccda]">
                {["Understand repository architecture.", "Trace requirements to implementation.", "Prioritize actionable findings.", "Verify proposed patches with test evidence."].map((item) => (
                  <li key={item} className="flex gap-3"><BadgeCheckIcon className="mt-1 size-4 shrink-0 text-[#78c8ff]" />{item}</li>
                ))}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section id="security" className="bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:px-8 md:py-28 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-xs font-semibold uppercase text-[#2e63c6]">Governance and trust</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold leading-[1.08] text-[#0d1b33] md:text-5xl">AI-assisted engineering. Human-controlled decisions.</h2>
          </div>
          <div>
            <p className="max-w-2xl text-base leading-8 text-[#617087]">
              DevIntel is designed to keep conclusions traceable and change decisions explicit. Findings are backed by stored evidence; fixes are reviewed before implementation; verification results are recorded; repository changes require authorization; and project activity remains available for review.
            </p>
            <div className="mt-8 grid gap-px bg-[#dbe3ef] sm:grid-cols-2">
              {["Evidence-backed findings", "Review before implementation", "Recorded verification", "Explicit repository authorization", "Traceable project activity", "Clear unverified areas"].map((item) => (
                <div key={item} className="flex min-h-20 items-center gap-3 bg-white px-5 text-sm font-medium text-[#20314d]"><LockKeyholeIcon className="size-4 text-[#367cff]" />{item}</div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="use-cases" className="bg-[#f7f9fc]">
        <div className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase text-[#2e63c6]">Use cases</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold leading-[1.08] text-[#0d1b33] md:text-5xl">One view across the software lifecycle.</h2>
          </div>
          <div className="mt-12 grid border-l border-t border-[#dbe3ef] md:grid-cols-2 lg:grid-cols-3">
            {USE_CASES.map(([title, detail]) => (
              <article key={title} className="min-h-44 border-b border-r border-[#dbe3ef] bg-white p-7"><h3 className="font-heading text-lg font-semibold text-[#17304f]">{title}</h3><p className="mt-3 text-sm leading-7 text-[#617087]">{detail}</p></article>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="bg-white">
        <div className="mx-auto max-w-4xl px-5 py-20 md:px-8 md:py-28">
          <p className="text-center text-xs font-semibold uppercase text-[#2e63c6]">FAQ</p>
          <h2 className="mt-4 text-center font-heading text-4xl font-semibold text-[#0d1b33] md:text-5xl">Questions about DevIntel</h2>
          <div className="mt-10 divide-y border-y border-[#dbe3ef]">
            {FAQS.map(([question, answer]) => (
              <details key={question} className="group py-5"><summary className="cursor-pointer list-none font-heading font-semibold text-[#20314d] group-open:text-[#367cff]">{question}</summary><p className="mt-3 pr-8 text-sm leading-7 text-[#617087]">{answer}</p></details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#07111f] text-white">
        <div className="mx-auto max-w-7xl px-5 py-20 text-center md:px-8 md:py-24">
          <p className="text-xs font-semibold uppercase text-[#78c8ff]">Build with clarity</p>
          <h2 className="mx-auto mt-4 max-w-4xl font-heading text-4xl font-semibold leading-[1.08] text-white md:text-6xl">Build with clarity. Ship with confidence.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-[#b9c6d8]">Understand your software, identify what needs attention, and make engineering decisions with evidence.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={PATHS.demo} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-[#367cff] px-6 text-sm font-medium text-white hover:bg-[#4b8aff]">Book a Demo <ArrowRightIcon className="size-4" /></Link>
            <Link href={PATHS.dashboard} className="inline-flex h-12 items-center justify-center rounded-md border border-white/20 px-6 text-sm font-medium text-white hover:bg-white/10">Explore DevIntel</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
