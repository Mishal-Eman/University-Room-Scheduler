import React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Booking } from "@/utils/types";
import { STATUS_META } from "@/lib/booking";

/** Consistent page wrapper: width, padding and entrance animation. */
export const Page: React.FC<{ children: React.ReactNode; className?: string; wide?: boolean }> = ({ children, className, wide }) => (
  <div className={cn("mx-auto w-full px-4 py-8 md:py-10 animate-fade-in-up", wide ? "max-w-[1200px]" : "max-w-6xl", className)}>{children}</div>
);

export const PageHeader: React.FC<{
  title: string; description?: React.ReactNode; eyebrow?: string; actions?: React.ReactNode; className?: string;
}> = ({ title, description, eyebrow, actions, className }) => (
  <div className={cn("mb-8 flex flex-wrap items-end justify-between gap-4", className)}>
    <div className="min-w-0">
      {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-umgreen">{eyebrow}</p>}
      <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground md:text-3xl">{title}</h1>
      {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground md:text-base">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

const TONES = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
  blue: "bg-sky-50 text-sky-700 ring-sky-100",
  rose: "bg-rose-50 text-rose-700 ring-rose-100",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
};
export type KitTone = keyof typeof TONES;

export const StatCard: React.FC<{
  label: string; value: React.ReactNode; icon: React.ElementType; tone?: KitTone; hint?: string; loading?: boolean; to?: string;
}> = ({ label, value, icon: Icon, tone = "green", hint, loading, to }) => {
  const body = (
    <div className={cn("group flex items-start gap-4 rounded-2xl border border-border/70 bg-white p-5 shadow-soft transition-all", to && "hover:-translate-y-0.5 hover:shadow-card")}>
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-4", TONES[tone])}><Icon className="h-5 w-5" /></span>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        {loading ? <Skeleton className="mt-1.5 h-8 w-14" /> : <p className="font-heading text-2xl font-semibold leading-tight">{value}</p>}
        {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
  return to ? <Link to={to} className="block">{body}</Link> : body;
};

export const Section: React.FC<{
  title: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; padded?: boolean;
}> = ({ title, description, action, children, className, padded = true }) => (
  <section className={cn("rounded-2xl border border-border/70 bg-white shadow-soft", className)}>
    <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
      <div><h2 className="font-heading text-base font-semibold">{title}</h2>{description && <p className="text-sm text-muted-foreground">{description}</p>}</div>
      {action}
    </div>
    <div className={padded ? "p-5" : ""}>{children}</div>
  </section>
);

export const EmptyState: React.FC<{
  icon: React.ElementType; title: string; description?: string; action?: React.ReactNode; className?: string;
}> = ({ icon: Icon, title, description, action, className }) => (
  <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
    <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-umgreen-50 text-umgreen ring-8 ring-umgreen-50/60"><Icon className="h-7 w-7" /></span>
    <h3 className="font-heading text-lg font-semibold">{title}</h3>
    {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const BookingStatusBadge: React.FC<{ status: Booking["status"]; className?: string }> = ({ status, className }) => {
  const m = STATUS_META[status] ?? STATUS_META.pending;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", m.cls, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />{m.label}
    </span>
  );
};

/** Calendar-style date chip used in lists. */
export const DateChip: React.FC<{ date: string; className?: string }> = ({ date, className }) => {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    <div className={cn("flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-umgreen-50 text-umgreen", className)}>
      <span className="text-[10px] font-semibold uppercase tracking-wider">{dt.toLocaleDateString("en-GB", { month: "short" })}</span>
      <span className="font-heading text-xl font-semibold leading-none">{dt.getDate()}</span>
    </div>
  );
};

export const ListSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-3">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}</div>
);
