export default function PlaceDetailLoading() {
  return (
    <div className="min-h-dvh text-ink">
      <header className="glass-surface sticky top-0 z-20 border-x-0 border-t-0">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="h-4 w-28 animate-pulse rounded bg-brief" />
          <div className="h-8 w-24 animate-pulse rounded-[10px] bg-brief" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <div className="glass-elevated space-y-4 rounded-[18px] p-5">
          <div className="flex items-center justify-between">
            <div className="h-4 w-32 animate-pulse rounded bg-brief" />
            <div className="h-5 w-28 animate-pulse rounded-[7px] bg-brief" />
          </div>
          <div className="h-[220px] w-full animate-pulse rounded-[14px] bg-brief sm:h-[272px]" />
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-12 w-16 shrink-0 animate-pulse rounded-[9px] bg-brief"
              />
            ))}
          </div>
          <div className="space-y-2 pt-1">
            <div className="h-7 w-2/3 animate-pulse rounded bg-brief" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-brief" />
          </div>
          <div className="h-11 w-full animate-pulse rounded-[10px] bg-brief" />
        </div>

        <div className="glass-surface space-y-3 rounded-[16px] p-5">
          <div className="h-4 w-32 animate-pulse rounded bg-brief" />
          <div className="h-4 w-full animate-pulse rounded bg-brief" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-brief" />
        </div>
      </main>
    </div>
  );
}
