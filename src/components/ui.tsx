import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "ink" }) {
  const look = {
    primary: "bg-primary text-on-primary hover:bg-primary/90",
    quiet: "border border-ink/15 bg-card text-ink hover:bg-paper",
    ink: "bg-ink text-on-ink hover:bg-ink/90",
  }[variant];
  return (
    <button
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition disabled:cursor-wait disabled:opacity-60 ${look} ${className}`}
    />
  );
}

export const fieldClass =
  "w-full rounded-2xl border border-ink/15 bg-card px-3 py-3 text-base text-ink outline-none placeholder:text-muted focus:border-primary";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-bold text-ink">{label}</span>
      {children}
    </label>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl bg-ink/5 px-3 py-2 text-sm font-semibold text-ink" role="alert">
      {children}
    </p>
  );
}

export function PageIntro({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 max-w-2xl">
      {eyebrow ? <p className="font-script text-2xl text-primary">{eyebrow}</p> : null}
      <h1 className="text-3xl font-extrabold tracking-tight text-ink md:text-4xl">{title}</h1>
      {children ? <div className="mt-2 text-base text-muted">{children}</div> : null}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-ink/20 bg-card px-5 py-8 text-center">
      <p className="font-bold text-ink">{title}</p>
      {children ? <div className="mt-1 text-sm text-muted">{children}</div> : null}
    </div>
  );
}

export function LoadingBlock({ label = "Laster…" }: { label?: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <div className="h-8 w-40 animate-pulse rounded-full bg-ink/10" />
      <div className="h-28 animate-pulse rounded-3xl bg-ink/10" />
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}
