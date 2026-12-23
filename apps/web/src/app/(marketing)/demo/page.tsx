import { DemoEnquiryForm } from "@/components/marketing/demo-enquiry-form";
import { BrandMark } from "@/components/brand/logo";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Book a demo",
  description: "Prepare a DevIntel demo enquiry for your software organization.",
  alternates: { canonical: "https://devintel.app/demo" },
};

export default function DemoPage() {
  return (
    <div className="min-h-[calc(100vh-8rem)] bg-[#f7f9fc]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:py-24">
        <div>
          <div className="flex items-center gap-2"><BrandMark /><span className="text-sm font-semibold">DevIntel</span></div>
          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-primary">Product demonstration</p>
          <h1 className="mt-4 max-w-xl font-heading text-5xl font-semibold leading-tight tracking-tight text-[#0d1b33]">
            See your software through business and engineering evidence.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-8 text-[#65738a]">
            Explore requirement traceability, repository intelligence, architecture relationships,
            findings, verification and approval workflows for your organization.
          </p>
        </div>
        <DemoEnquiryForm />
      </div>
    </div>
  );
}
