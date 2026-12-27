export default function ExploreLoading() {
  return (
    <div className="theme-canvas-bg flex h-dvh w-full flex-col overflow-hidden lg:flex-row">
      <section className="flex h-full w-full flex-col border-hairline lg:w-[468px] lg:shrink-0 lg:border-r">
        <div className="glass-surface flex h-14 items-center justify-between border-x-0 border-t-0 px-4">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-restaurant" />
            <span className="text-[17px] font-bold tracking-[-0.02em] text-ink">
              milano asia
            </span>
          </div>
          <div className="h-8 w-24 animate-pulse rounded-[9px] bg-brief" />
        </div>

        <div className="space-y-3 border-b border-hairline px-4 py-3.5">
          <div className="h-10 w-full animate-pulse rounded-[10px] bg-brief" />
          <div className="h-10 w-full animate-pulse rounded-[10px] bg-brief" />
          <div className="flex gap-2">
            <div className="h-9 w-28 animate-pulse rounded-[9px] bg-brief" />
            <div className="h-9 w-24 animate-pulse rounded-[9px] bg-brief" />
            <div className="h-9 w-32 animate-pulse rounded-[9px] bg-brief" />
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-hidden px-4 py-3.5">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="glass-surface flex items-start gap-3 rounded-[14px] p-3"
            >
              <div className="h-[84px] w-[84px] shrink-0 animate-pulse rounded-[10px] bg-brief" />
              <div className="flex-1 space-y-2 pt-1">
                <div className="h-4 w-2/3 animate-pulse rounded bg-brief" />
                <div className="h-3.5 w-full animate-pulse rounded bg-brief" />
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-brief" />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="hidden flex-1 items-center justify-center lg:flex">
        <div className="glass-pill rounded-full px-4 py-2 text-[13px] font-semibold text-ink-muted">
          Loading Milan map...
        </div>
      </section>
    </div>
  );
}
