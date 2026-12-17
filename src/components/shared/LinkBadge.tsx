import { ArrowDownLeft, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  tone?: "in" | "out";
  className?: string;
  title?: string;
};

/**
 * Tiny pill used to indicate that a row references — or is referenced by —
 * a row in another module. Pure presentation, no data fetching.
 */
export function LinkBadge({ label, tone = "in", className, title }: Props) {
  const Icon = tone === "in" ? ArrowDownLeft : Link2;
  return (
    <span
      title={title ?? label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
        tone === "in"
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
        className,
      )}
    >
      <Icon className="h-2.5 w-2.5" />
      {label}
    </span>
  );
}
