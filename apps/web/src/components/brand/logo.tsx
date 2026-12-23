import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  showWordmark?: boolean;
};

export function BrandLogo({ className, showWordmark = true }: BrandLogoProps) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      {showWordmark ? (
        <span className="font-heading text-sm font-semibold tracking-tight text-foreground">
          DevIntel
        </span>
      ) : null}
    </span>
  );
}

export function BrandMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      className="size-7 shrink-0"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M8 20.5V18l4-6 3 4.5 5-7.5 4 6v5.5H8Z"
        className="fill-primary-foreground"
      />
      <circle cx="22" cy="9.5" r="1.4" className="fill-primary-foreground" />
    </svg>
  );
}
