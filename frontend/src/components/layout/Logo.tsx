import { cn } from "@/lib/utils";

/** Splits a long institute name into two balanced lines, e.g.
 *  "Gayatri Vidya Parishad" / "Institute of Higher Learning and Research". */
function splitName(name: string): [string, string | null] {
  const idx = name.search(/\s(Institute|College|University)\b/);
  if (idx > 0) return [name.slice(0, idx), name.slice(idx + 1)];
  return [name, null];
}

export function Logo({ name, light = false, compact = false }: { name: string; light?: boolean; compact?: boolean }) {
  const [first, second] = splitName(name);
  return (
    <div className="flex items-center gap-3">
      <img
        src="/logo.png"
        alt={`${name} logo`}
        width={44}
        height={44}
        className={cn("h-11 w-11 shrink-0 rounded-full shadow-sm", light && "ring-2 ring-white/20")}
      />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className={cn("font-serif text-[15px] font-semibold", light ? "text-white" : "text-navy")}>{first}</p>
          {second && <p className={cn("text-[11px] font-medium", light ? "text-navy-100" : "text-foreground/70")}>{second}</p>}
          <p className={cn("text-[10px] font-semibold uppercase tracking-[0.16em]", light ? "text-gold-100" : "text-gold-700")}>PhD Admissions</p>
        </div>
      )}
    </div>
  );
}
