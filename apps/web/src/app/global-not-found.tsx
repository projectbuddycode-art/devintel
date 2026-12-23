import { buttonVariants } from "@/components/ui/button";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Not found · DevIntel",
};

export default function GlobalNotFound() {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col items-center justify-center gap-3 bg-background px-6 text-center font-sans text-foreground">
        <p className="text-xs font-medium tracking-wide text-primary uppercase">404</p>
        <h1 className="font-heading text-2xl font-semibold">Page not found</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          The route does not exist in DevIntel.
        </p>
        <Link href={PATHS.home} className={cn(buttonVariants())}>
          Back to home
        </Link>
      </body>
    </html>
  );
}
