import type { Place } from "@/domain/entities/place.schema";

interface PlacePlateIllustrationProps {
  place: Place;
  className?: string;
}

type PlateMotif =
  | "sichuan"
  | "noodles"
  | "dimsum"
  | "ramen"
  | "izakaya"
  | "sushi"
  | "bbq"
  | "thai"
  | "pho"
  | "grill"
  | "supermarket"
  | "snacks"
  | "ceramics"
  | "herbs"
  | "tofu";

function pickMotif(place: Place): PlateMotif {
  if (place.kind === "restaurant") {
    if (place.cuisines.includes("sichuan")) return "sichuan";
    if (place.cuisines.includes("ramen")) return "ramen";
    if (place.cuisines.includes("cantonese")) return "dimsum";
    if (place.cuisines.includes("izakaya")) return "izakaya";
    if (
      place.cuisines.includes("hotpot-bbq") ||
      place.cuisines.includes("korean")
    )
      return "bbq";
    if (place.cuisines.includes("thai")) return "thai";
    if (place.cuisines.includes("vietnamese")) return "pho";
    if (place.cuisines.includes("filipino")) return "grill";
    if (place.cuisines.includes("japanese")) return "sushi";
    return "noodles";
  }
  if (place.stockTags.includes("fresh-tofu") && place.scale === "mini-market") {
    if (place.regionsStocked.includes("japanese")) return "ceramics";
    return "tofu";
  }
  if (place.scale === "supermarket") return "supermarket";
  if (place.stockTags.includes("k-beauty")) return "snacks";
  if (place.regionsStocked.includes("southeast-asian")) return "herbs";
  return "supermarket";
}

export function PlacePlateIllustration({
  place,
  className = "h-full w-full",
}: PlacePlateIllustrationProps) {
  const motif = pickMotif(place);
  const accent = place.kind === "restaurant" ? "#B8332A" : "#24533A";
  const ink = "#151412";
  const grid = "#DDD7C9";

  return (
    <svg
      viewBox="0 0 84 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Subtle archival ledger grid */}
      <path
        d="M14 0V64M28 0V64M42 0V64M56 0V64M70 0V64M0 16H84M0 32H84M0 48H84"
        stroke={grid}
        strokeWidth="0.6"
      />

      {motif === "sichuan" ? (
        <g>
          {/* Dry-pot wok with chili accents */}
          <path
            d="M18 34H66C64 46 55 52 42 52C29 52 20 46 18 34Z"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d="M12 32H20M64 32H72" stroke={ink} strokeWidth="1.8" />
          <path
            d="M27 31C31 24 38 24 41 29C44 23 53 24 56 31"
            stroke={accent}
            strokeWidth="1.7"
          />
          <circle cx="34" cy="30" r="2.2" fill={accent} />
          <circle cx="48" cy="29" r="2.2" fill={accent} />
          <path
            d="M35 19C35 15 38 14 38 10M46 18C46 14 49 13 49 9"
            stroke={ink}
            strokeWidth="1.2"
          />
        </g>
      ) : null}

      {motif === "noodles" || motif === "ramen" || motif === "pho" ? (
        <g>
          {/* Bowl + chopsticks + noodle strands */}
          <path
            d="M19 33H65C63 45 54 51 42 51C30 51 21 45 19 33Z"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d="M33 51V55H51V51" stroke={ink} strokeWidth="1.5" />
          <path d="M22 38H62" stroke={accent} strokeWidth="1.4" />
          {/* Chopsticks lifting noodles */}
          <path d="M36 14L68 20M36 19L68 25" stroke={ink} strokeWidth="1.5" />
          <path
            d="M36 20V32M40 21V32M44 22V32"
            stroke={accent}
            strokeWidth="1.4"
          />
          {motif === "ramen" ? (
            <circle
              cx="29"
              cy="30"
              r="4"
              fill="#FCFBF8"
              stroke={accent}
              strokeWidth="1.4"
            />
          ) : null}
          {motif === "pho" ? (
            <path
              d="M25 32C25 27 30 25 33 28C30 31 28 32 25 32Z"
              fill={accent}
            />
          ) : null}
        </g>
      ) : null}

      {motif === "dimsum" ? (
        <g>
          {/* Bamboo steamer basket + 3 pleated dumplings */}
          <rect
            x="20"
            y="26"
            width="44"
            height="24"
            rx="1"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d="M20 35H64M20 43H64" stroke={ink} strokeWidth="1.2" />
          <path
            d="M28 26C28 20 35 20 35 26M39 26C39 19 46 19 46 26M50 26C50 20 57 20 57 26"
            fill="#FCFBF8"
            stroke={accent}
            strokeWidth="1.6"
          />
          <path d="M34 14V10M43 13V9M52 14V10" stroke={ink} strokeWidth="1.2" />
        </g>
      ) : null}

      {motif === "izakaya" ? (
        <g>
          {/* Yakitori skewers + sake tokkuri */}
          <path d="M16 44L52 22M20 50L56 28" stroke={ink} strokeWidth="1.4" />
          <rect
            x="25"
            y="34"
            width="7"
            height="5"
            transform="rotate(-31 25 34)"
            fill={accent}
          />
          <rect
            x="35"
            y="28"
            width="7"
            height="5"
            transform="rotate(-31 35 28)"
            fill={ink}
          />
          <rect
            x="30"
            y="40"
            width="7"
            height="5"
            transform="rotate(-31 30 40)"
            fill={accent}
          />
          {/* Sake carafe */}
          <path
            d="M61 18H67L66 25L70 36V49H58V36L62 25L61 18Z"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.5"
          />
          <path d="M58 40H70" stroke={accent} strokeWidth="1.4" />
        </g>
      ) : null}

      {motif === "sushi" ? (
        <g>
          {/* Wooden geta board + 2 nigiri */}
          <rect
            x="16"
            y="38"
            width="52"
            height="7"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d="M24 45V51M60 45V51" stroke={ink} strokeWidth="2" />
          <rect
            x="22"
            y="27"
            width="16"
            height="10"
            rx="3"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.5"
          />
          <path
            d="M21 29C25 23 35 23 39 29"
            fill={accent}
            stroke={ink}
            strokeWidth="1.3"
          />
          <rect
            x="46"
            y="27"
            width="16"
            height="10"
            rx="3"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.5"
          />
          <path
            d="M45 29C49 23 59 23 63 29"
            fill={accent}
            stroke={ink}
            strokeWidth="1.3"
          />
        </g>
      ) : null}

      {motif === "bbq" || motif === "grill" ? (
        <g>
          {/* Tabletop grill grate + ember mark */}
          <circle
            cx="42"
            cy="35"
            r="17"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <circle cx="42" cy="35" r="12" stroke={accent} strokeWidth="1.3" />
          <path
            d="M30 31H54M29 35H55M30 39H54M38 23V47M46 23V47"
            stroke={ink}
            strokeWidth="1.2"
          />
          <path
            d="M36 14C36 11 39 10 39 8M48 14C48 11 51 10 51 8"
            stroke={accent}
            strokeWidth="1.3"
          />
        </g>
      ) : null}

      {motif === "thai" ? (
        <g>
          {/* Stone mortar & pestle with leaf */}
          <path
            d="M24 30H60L55 49H29L24 30Z"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d="M27 52H57" stroke={ink} strokeWidth="1.8" />
          <path d="M44 30L56 13" stroke={ink} strokeWidth="2.4" />
          <path d="M27 29C24 22 31 18 36 22C34 27 31 29 27 29Z" fill={accent} />
        </g>
      ) : null}

      {motif === "supermarket" ? (
        <g>
          {/* Market crate with produce & rice sack */}
          <rect
            x="18"
            y="30"
            width="48"
            height="22"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d="M18 38H66M18 45H66" stroke={ink} strokeWidth="1.2" />
          {/* Rice sack & greens peeking out */}
          <rect
            x="24"
            y="16"
            width="15"
            height="14"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.5"
          />
          <path d="M28 22H35M28 26H35" stroke={accent} strokeWidth="1.4" />
          <path d="M44 30C44 21 51 15 56 15C56 23 52 28 48 30Z" fill={accent} />
          <path
            d="M52 30C53 23 59 19 63 20C62 26 58 29 54 30Z"
            fill="#FCFBF8"
            stroke={accent}
            strokeWidth="1.4"
          />
        </g>
      ) : null}

      {motif === "snacks" ? (
        <g>
          {/* Pantry bottle + ramyun pack */}
          <rect
            x="20"
            y="22"
            width="24"
            height="29"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <rect x="24" y="27" width="16" height="8" fill={accent} />
          <path d="M24 41H40M24 45H35" stroke={ink} strokeWidth="1.3" />
          <path
            d="M53 16H61V22L64 27V51H50V27L53 22V16Z"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.5"
          />
          <rect x="53" y="32" width="8" height="10" fill={accent} />
        </g>
      ) : null}

      {motif === "tofu" ? (
        <g>
          {/* Wooden tofu tray + cut tofu blocks */}
          <path
            d="M17 38L27 24H67L57 38H17Z"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.5"
          />
          <path d="M17 38V48H57V38" stroke={ink} strokeWidth="1.5" />
          <path d="M57 48L67 34V24" stroke={ink} strokeWidth="1.5" />
          <path
            d="M30 24L20 38M43 24L33 38M56 24L46 38M22 31H62"
            stroke={accent}
            strokeWidth="1.3"
          />
        </g>
      ) : null}

      {motif === "ceramics" ? (
        <g>
          {/* Japanese donburi bowl + matcha whisk */}
          <path
            d="M19 31H53C51 44 45 50 36 50C27 50 21 44 19 31Z"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d="M29 50V54H43V50" stroke={ink} strokeWidth="1.5" />
          <path d="M22 38H50" stroke={accent} strokeWidth="2" />
          <rect
            x="58"
            y="20"
            width="10"
            height="30"
            rx="2"
            fill="#FCFBF8"
            stroke={ink}
            strokeWidth="1.5"
          />
          <path
            d="M58 29H68M61 20V29M65 20V29"
            stroke={accent}
            strokeWidth="1.2"
          />
        </g>
      ) : null}

      {motif === "herbs" ? (
        <g>
          {/* Fresh Thai herbs & lemongrass bundle */}
          <path d="M26 50L52 16M33 52L59 18" stroke={ink} strokeWidth="1.6" />
          <path d="M27 33C20 27 23 18 32 19C35 26 32 31 27 33Z" fill={accent} />
          <path d="M52 38C56 30 65 29 67 36C62 41 56 41 52 38Z" fill={accent} />
          <path d="M35 37L46 43" stroke={accent} strokeWidth="2.2" />
        </g>
      ) : null}
    </svg>
  );
}
