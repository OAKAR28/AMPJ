import type { Place } from "@/domain/entities/place.schema";

interface FieldBriefBoxProps {
  place: Place;
}

export function FieldBriefBox({ place }: FieldBriefBoxProps) {
  const highlightsLabel =
    place.kind === "restaurant" ? "What to order" : "Stock highlights";
  const isRestaurant = place.kind === "restaurant";

  return (
    <section
      aria-label="Field brief"
      className="rounded-[18px] border border-hairline bg-surface p-5 shadow-[0_8px_24px_rgba(80,55,20,0.06)]"
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-hairline pb-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              isRestaurant ? "bg-restaurant" : "bg-market"
            }`}
          />
          <h2 className="text-[14px] font-extrabold text-ink whitespace-nowrap">
            What to know
          </h2>
        </div>
        <span className="text-[12px] font-semibold text-ink-subtle whitespace-nowrap tabular-nums">
          Checked {place.lastVerified}
        </span>
      </div>

      <p className="text-[14.5px] leading-[1.6] text-ink-muted">
        {place.fieldBrief.summary}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 border-t border-hairline pt-4 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[12.5px] font-extrabold text-ink">
            {highlightsLabel}
          </h3>
          <ul className="space-y-1.5">
            {place.fieldBrief.mustTry.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-[13.5px] leading-[1.45] text-ink"
              >
                <span
                  aria-hidden="true"
                  className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${
                    isRestaurant ? "bg-restaurant" : "bg-market"
                  }`}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-2 text-[12.5px] font-extrabold text-ink">
            Good to know
          </h3>
          <ul className="space-y-1.5">
            {place.fieldBrief.practicalNotes.map((note) => (
              <li
                key={note}
                className="flex items-start gap-2 text-[13.5px] leading-[1.45] text-ink-muted"
              >
                <span
                  aria-hidden="true"
                  className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ink-subtle"
                />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
