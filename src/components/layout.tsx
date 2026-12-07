export function Page({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto w-full px-4 py-6 md:py-8 ${wide ? "max-w-6xl" : "max-w-6xl"}`}>{children}</div>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-ink/10 pt-6 text-sm text-muted">
      <p className="font-bold text-ink">Åkerblink · Åkerblink nærmiljølag</p>
      <p className="mt-2 flex flex-wrap gap-4">
        <a className="font-bold text-primary" href="https://akerblink.example.com/" target="_blank" rel="noreferrer">
          Åkerblink nærmiljølag
        </a>
        <a
          className="font-bold text-primary"
          href="https://akerblink.example.com/social"
          target="_blank"
          rel="noreferrer"
        >
          Sosiale medier
        </a>
      </p>
    </footer>
  );
}
