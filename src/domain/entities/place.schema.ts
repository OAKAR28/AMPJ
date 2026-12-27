import { z } from "zod";

export const WeekdaySchema = z.enum([
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
]);
export type Weekday = z.infer<typeof WeekdaySchema>;

export const WEEKDAYS: readonly Weekday[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const TimeIntervalSchema = z.object({
  open: z.string().regex(TIME_24H_REGEX, "Expected HH:MM in 24-hour format"),
  close: z.string().regex(TIME_24H_REGEX, "Expected HH:MM in 24-hour format"),
});
export type TimeInterval = z.infer<typeof TimeIntervalSchema>;

export const OpeningHoursSchema = z.object({
  mon: z.array(TimeIntervalSchema),
  tue: z.array(TimeIntervalSchema),
  wed: z.array(TimeIntervalSchema),
  thu: z.array(TimeIntervalSchema),
  fri: z.array(TimeIntervalSchema),
  sat: z.array(TimeIntervalSchema),
  sun: z.array(TimeIntervalSchema),
});
export type OpeningHours = z.infer<typeof OpeningHoursSchema>;

export const HoursSourceSchema = z.enum([
  "google",
  "osm",
  "community",
  "estimated",
]);
export type HoursSource = z.infer<typeof HoursSourceSchema>;

export const PhotoSourceSchema = z.enum([
  "google",
  "community",
  "representative",
]);
export type PhotoSource = z.infer<typeof PhotoSourceSchema>;

export const BusinessStatusSchema = z.enum([
  "OPERATIONAL",
  "CLOSED_TEMPORARILY",
  "CLOSED_PERMANENTLY",
]);
export type BusinessStatus = z.infer<typeof BusinessStatusSchema>;

export const ZoneSchema = z.enum([
  "paolo-sarpi",
  "loreto-padova",
  "centrale",
  "porta-venezia",
  "navigli",
  "isola",
  "citta-studi",
  "brera-moscova",
  "other",
]);
export type Zone = z.infer<typeof ZoneSchema>;

export const ZONE_LABELS: Record<Zone, string> = {
  "paolo-sarpi": "Paolo Sarpi",
  "loreto-padova": "Loreto / Padova",
  centrale: "Centrale",
  "porta-venezia": "Porta Venezia",
  navigli: "Navigli",
  isola: "Isola",
  "citta-studi": "Città Studi",
  "brera-moscova": "Brera / Moscova",
  other: "Other Milan",
};

export const ZONE_CODES: Record<Zone, string> = {
  "paolo-sarpi": "SRP",
  "loreto-padova": "LOR",
  centrale: "CNT",
  "porta-venezia": "PVZ",
  navigli: "NVG",
  isola: "ISL",
  "citta-studi": "CST",
  "brera-moscova": "BRE",
  other: "MIL",
};

export const MetroLineSchema = z.enum(["M1", "M2", "M3", "M4", "M5"]);
export type MetroLine = z.infer<typeof MetroLineSchema>;

export const NearestMetroSchema = z.object({
  line: MetroLineSchema,
  station: z.string().min(1).max(80),
  walkMinutes: z.number().int().min(1).max(60),
});
export type NearestMetro = z.infer<typeof NearestMetroSchema>;

export const CoordinatesSchema = z.object({
  lat: z.number().min(45.35).max(45.6),
  lng: z.number().min(9.0).max(9.35),
});
export type Coordinates = z.infer<typeof CoordinatesSchema>;

export const PriceTierSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);
export type PriceTier = z.infer<typeof PriceTierSchema>;

export const FieldBriefSchema = z.object({
  summary: z.string().min(20).max(520),
  mustTry: z.array(z.string().min(1).max(120)).min(3).max(5),
  practicalNotes: z.array(z.string().min(1).max(160)).min(2).max(3),
});
export type FieldBrief = z.infer<typeof FieldBriefSchema>;

export const SafeHttpsUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .refine(
    (value) => /^https:\/\//i.test(value),
    "URL must start with https://",
  );

export const OptionalSafeHttpsUrlSchema = z
  .union([SafeHttpsUrlSchema, z.literal("").transform(() => undefined)])
  .optional();

export const ExternalLinksSchema = z.object({
  menuUrl: SafeHttpsUrlSchema.optional(),
  website: SafeHttpsUrlSchema.optional(),
  instagram: SafeHttpsUrlSchema.optional(),
});
export type ExternalLinks = z.infer<typeof ExternalLinksSchema>;

export const ThumbnailUrlSchema = z
  .string()
  .refine(
    (value) => value.startsWith("/") || /^https:\/\//i.test(value),
    "Expected relative /path or https:// URL",
  )
  .nullable();

export const BasePlaceSchema = z.object({
  id: z.string().min(1),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Expected kebab-case slug"),
  name: z.string().min(1).max(120),
  nativeName: z.string().min(1).max(120).optional(),
  zone: ZoneSchema,
  nearestMetro: NearestMetroSchema,
  address: z.string().min(5).max(180),
  coordinates: CoordinatesSchema,
  priceTier: PriceTierSchema,
  thumbnailUrl: ThumbnailUrlSchema,
  shortPreview: z.string().min(10).max(115),
  fieldBrief: FieldBriefSchema,
  externalLinks: ExternalLinksSchema,
  openingHours: OpeningHoursSchema,
  hoursSource: HoursSourceSchema.optional(),
  photoSource: PhotoSourceSchema.optional(),
  googlePlaceId: z.string().min(1).max(180).optional(),
  googleMapsUri: SafeHttpsUrlSchema.optional(),
  googleRating: z.number().min(1).max(5).optional(),
  googleReviewCount: z.number().int().min(0).optional(),
  businessStatus: BusinessStatusSchema.optional(),
  lastVerified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  version: z.number().int().min(1),
});

export const CuisineSchema = z.enum([
  "chinese",
  "sichuan",
  "cantonese",
  "japanese",
  "ramen",
  "izakaya",
  "korean",
  "thai",
  "vietnamese",
  "filipino",
  "south-asian",
  "hotpot-bbq",
]);
export type Cuisine = z.infer<typeof CuisineSchema>;

export const CUISINE_LABELS: Record<Cuisine, string> = {
  chinese: "Chinese",
  sichuan: "Sichuan",
  cantonese: "Cantonese",
  japanese: "Japanese",
  ramen: "Ramen",
  izakaya: "Izakaya",
  korean: "Korean",
  thai: "Thai",
  vietnamese: "Vietnamese",
  filipino: "Filipino",
  "south-asian": "South Asian",
  "hotpot-bbq": "Hotpot & BBQ",
};

export const DiningStyleSchema = z.enum([
  "authentic",
  "street-food",
  "modern",
  "ayce",
]);
export type DiningStyle = z.infer<typeof DiningStyleSchema>;

export const DINING_STYLE_LABELS: Record<DiningStyle, string> = {
  authentic: "Authentic",
  "street-food": "Street food",
  modern: "Modern",
  ayce: "AYCE",
};

export const DietaryTagSchema = z.enum([
  "halal",
  "veg-friendly",
  "late-night",
  "solo-friendly",
]);
export type DietaryTag = z.infer<typeof DietaryTagSchema>;

export const DIETARY_TAG_LABELS: Record<DietaryTag, string> = {
  halal: "Halal",
  "veg-friendly": "Veg-friendly",
  "late-night": "Late night",
  "solo-friendly": "Solo-friendly",
};

export const RestaurantPlaceSchema = BasePlaceSchema.extend({
  kind: z.literal("restaurant"),
  cuisines: z.array(CuisineSchema).min(1),
  diningStyle: DiningStyleSchema,
  dietaryTags: z.array(DietaryTagSchema),
});
export type RestaurantPlace = z.infer<typeof RestaurantPlaceSchema>;

export const MarketScaleSchema = z.enum(["mini-market", "supermarket"]);
export type MarketScale = z.infer<typeof MarketScaleSchema>;

export const MARKET_SCALE_LABELS: Record<MarketScale, string> = {
  "mini-market": "Mini-market",
  supermarket: "Supermarket",
};

export const RegionStockedSchema = z.enum([
  "chinese",
  "japanese",
  "korean",
  "southeast-asian",
  "south-asian",
  "pan-asian",
]);
export type RegionStocked = z.infer<typeof RegionStockedSchema>;

export const REGION_STOCKED_LABELS: Record<RegionStocked, string> = {
  chinese: "Chinese",
  japanese: "Japanese",
  korean: "Korean",
  "southeast-asian": "Southeast Asian",
  "south-asian": "South Asian",
  "pan-asian": "Pan-Asian",
};

export const StockTagSchema = z.enum([
  "fresh-produce",
  "frozen-hotpot",
  "fresh-tofu",
  "snacks-drinks",
  "kitchenware",
  "halal-meat",
  "k-beauty",
  "bulk-rice",
]);
export type StockTag = z.infer<typeof StockTagSchema>;

export const STOCK_TAG_LABELS: Record<StockTag, string> = {
  "fresh-produce": "Fresh produce",
  "frozen-hotpot": "Frozen & hotpot",
  "fresh-tofu": "Fresh tofu",
  "snacks-drinks": "Snacks & drinks",
  kitchenware: "Kitchenware",
  "halal-meat": "Halal meat",
  "k-beauty": "K-beauty",
  "bulk-rice": "Bulk rice",
};

export const MarketPlaceSchema = BasePlaceSchema.extend({
  kind: z.literal("market"),
  scale: MarketScaleSchema,
  regionsStocked: z.array(RegionStockedSchema).min(1),
  stockTags: z.array(StockTagSchema),
});
export type MarketPlace = z.infer<typeof MarketPlaceSchema>;

export const PlaceSchema = z.discriminatedUnion("kind", [
  RestaurantPlaceSchema,
  MarketPlaceSchema,
]);
export type Place = z.infer<typeof PlaceSchema>;

export const PlaceKindFilterSchema = z.enum(["all", "restaurant", "market"]);
export type PlaceKindFilter = z.infer<typeof PlaceKindFilterSchema>;

export const UserCoordsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type UserCoords = z.infer<typeof UserCoordsSchema>;

export const SortModeSchema = z.enum(["default", "price-asc", "price-desc"]);
export type SortMode = z.infer<typeof SortModeSchema>;

export const PlaceFilterSchema = z.object({
  kind: PlaceKindFilterSchema.default("all"),
  zone: ZoneSchema.optional(),
  cuisine: CuisineSchema.optional(),
  diningStyle: DiningStyleSchema.optional(),
  authenticOnly: z.boolean().optional(),
  scale: MarketScaleSchema.optional(),
  stockTag: StockTagSchema.optional(),
  dietaryTag: DietaryTagSchema.optional(),
  openNow: z.boolean().optional(),
  q: z.string().max(120).optional(),
  sortBy: SortModeSchema.optional(),
  userCoords: UserCoordsSchema.optional(),
});
export type PlaceFilter = z.infer<typeof PlaceFilterSchema>;

const BooleanQueryFlagSchema = z
  .enum(["true", "false", "1", "0"])
  .transform((value) => value === "true" || value === "1");

const FiniteNumberQuerySchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) => Number(value))
  .refine((value) => Number.isFinite(value), "Expected finite number");

export const PlaceQueryParamsSchema = z
  .object({
    kind: PlaceKindFilterSchema.optional(),
    zone: ZoneSchema.optional(),
    cuisine: CuisineSchema.optional(),
    diningStyle: DiningStyleSchema.optional(),
    authenticOnly: BooleanQueryFlagSchema.optional(),
    scale: MarketScaleSchema.optional(),
    stockTag: StockTagSchema.optional(),
    dietaryTag: DietaryTagSchema.optional(),
    openNow: BooleanQueryFlagSchema.optional(),
    q: z.string().max(120).optional(),
    sortBy: SortModeSchema.optional(),
    lat: FiniteNumberQuerySchema.refine(
      (value) => value >= -90 && value <= 90,
      "Latitude out of range",
    ).optional(),
    lng: FiniteNumberQuerySchema.refine(
      (value) => value >= -180 && value <= 180,
      "Longitude out of range",
    ).optional(),
  })
  .transform((parsed): PlaceFilter => {
    const userCoords =
      parsed.lat !== undefined && parsed.lng !== undefined
        ? { lat: parsed.lat, lng: parsed.lng }
        : undefined;
    return {
      kind: parsed.kind ?? "all",
      zone: parsed.zone,
      cuisine: parsed.cuisine,
      diningStyle: parsed.diningStyle,
      authenticOnly: parsed.authenticOnly,
      scale: parsed.scale,
      stockTag: parsed.stockTag,
      dietaryTag: parsed.dietaryTag,
      openNow: parsed.openNow,
      q: parsed.q?.trim() || undefined,
      sortBy: parsed.sortBy,
      userCoords,
    };
  });

// =============================================================================
// Security Scanner & Control Space Moderation Schemas
// =============================================================================

export const SecurityFlagSeveritySchema = z.enum([
  "low",
  "medium",
  "high",
  "critical",
]);
export type SecurityFlagSeverity = z.infer<typeof SecurityFlagSeveritySchema>;

export const SecurityVerdictSchema = z.enum(["clean", "warning", "blocked"]);
export type SecurityVerdict = z.infer<typeof SecurityVerdictSchema>;

export const SecurityFlagSchema = z.object({
  code: z.string().min(1),
  severity: SecurityFlagSeveritySchema,
  field: z.string().min(1),
  message: z.string().min(1),
});
export type SecurityFlag = z.infer<typeof SecurityFlagSchema>;

export const SecurityScanResultSchema = z.object({
  verdict: SecurityVerdictSchema,
  riskScore: z.number().int().min(0).max(100),
  flags: z.array(SecurityFlagSchema),
});
export type SecurityScanResult = z.infer<typeof SecurityScanResultSchema>;

export const PlaceSubmissionInputSchema = z.object({
  kind: z.enum(["restaurant", "market"]),
  name: z.string().trim().min(2, "Place name is required").max(120),
  nativeName: z.string().trim().max(120).optional(),
  zone: ZoneSchema,
  address: z.string().trim().min(5, "Street address is required").max(180),
  coordinates: CoordinatesSchema.optional(),
  specialty: z.string().trim().min(5, "Tell us what it is known for").max(280),
  websiteOrLink: OptionalSafeHttpsUrlSchema,
  submitterName: z.string().trim().max(60).optional(),
  submitterNote: z.string().trim().max(400).optional(),
  openingHoursNote: z.string().trim().max(240).optional(),
  /** Anti-bot honeypot field — must remain blank for real humans */
  companyWebsite: z.string().max(120).optional(),
});
export type PlaceSubmissionInput = z.infer<typeof PlaceSubmissionInputSchema>;

export const PlaceEditProposalInputSchema = z.object({
  submittedBy: z.string().trim().min(2).max(60).optional(),
  proposedName: z.string().trim().min(2).max(120).optional(),
  proposedNativeName: z.string().trim().max(120).optional(),
  proposedZone: ZoneSchema.optional(),
  proposedAddress: z.string().trim().min(5).max(180).optional(),
  proposedCoordinates: CoordinatesSchema.optional(),
  proposedOpeningHours: OpeningHoursSchema.optional(),
  proposedHoursNote: z.string().trim().max(300).optional(),
  proposedPriceTier: PriceTierSchema.optional(),
  proposedShortPreview: z.string().trim().min(10).max(115).optional(),
  proposedWebsite: OptionalSafeHttpsUrlSchema,
  proposedMenuUrl: OptionalSafeHttpsUrlSchema,
  proposedPhotoUrl: OptionalSafeHttpsUrlSchema,
  markPermanentlyClosed: z.boolean().optional(),
  markNonAsian: z.boolean().optional(),
  reason: z.string().trim().min(5, "Explain what needs updating").max(500),
  /** Anti-bot honeypot field — must remain blank for real humans */
  companyWebsite: z.string().max(120).optional(),
});
export type PlaceEditProposalInput = z.infer<
  typeof PlaceEditProposalInputSchema
>;

export const ChangeRequestDiffItemSchema = z.object({
  field: z.string().min(1),
  before: z.string().nullable(),
  after: z.string().nullable(),
});
export type ChangeRequestDiffItem = z.infer<typeof ChangeRequestDiffItemSchema>;

export const ChangeRequestTypeSchema = z.enum(["add", "edit"]);
export type ChangeRequestType = z.infer<typeof ChangeRequestTypeSchema>;

export const ChangeRequestStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "quarantined",
]);
export type ChangeRequestStatus = z.infer<typeof ChangeRequestStatusSchema>;

export const ChangeRequestActorSchema = z.enum(["admin", "ai-agent", "system"]);
export type ChangeRequestActor = z.infer<typeof ChangeRequestActorSchema>;

export const ChangeRequestSchema = z.object({
  id: z.string().min(1),
  requestType: ChangeRequestTypeSchema,
  targetPlaceId: z.string().nullable(),
  targetPlaceSlug: z.string().nullable(),
  targetPlaceName: z.string().min(1),
  submittedBy: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  diff: z.array(ChangeRequestDiffItemSchema),
  securityScan: SecurityScanResultSchema,
  status: ChangeRequestStatusSchema,
  reviewedBy: ChangeRequestActorSchema.nullable(),
  reviewNote: z.string().nullable(),
  createdAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable(),
});
export type ChangeRequest = z.infer<typeof ChangeRequestSchema>;

export const AdminAuditEntrySchema = z.object({
  id: z.string().min(1),
  actor: ChangeRequestActorSchema,
  action: z.string().min(1),
  targetId: z.string().nullable(),
  summary: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type AdminAuditEntry = z.infer<typeof AdminAuditEntrySchema>;

export const GeocodeSuggestionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  address: z.string().min(1),
  zone: ZoneSchema,
  coordinates: CoordinatesSchema,
});
export type GeocodeSuggestion = z.infer<typeof GeocodeSuggestionSchema>;

export const PlaceSubmissionSchema = PlaceSubmissionInputSchema.extend({
  id: z.string().min(1),
  createdAt: z.string().datetime(),
  status: z.enum(["pending_review", "approved", "rejected"]),
});
export type PlaceSubmission = z.infer<typeof PlaceSubmissionSchema>;

export const IssueReasonSchema = z.enum([
  "wrong-hours",
  "permanently-closed",
  "wrong-address-or-pin",
  "wrong-category-or-tags",
  "not-asian-place",
  "outdated-menu-or-link",
  "other",
]);
export type IssueReason = z.infer<typeof IssueReasonSchema>;

export const ISSUE_REASON_LABELS: Record<IssueReason, string> = {
  "wrong-hours": "Outdated opening hours",
  "permanently-closed": "Permanently closed",
  "wrong-address-or-pin": "Wrong address or map pin",
  "wrong-category-or-tags": "Incorrect tags or category",
  "not-asian-place": "Not an Asian restaurant or market",
  "outdated-menu-or-link": "Broken menu or link",
  other: "Other factual correction",
};

export const IssueReportInputSchema = z.object({
  placeId: z.string().trim().min(1, "placeId is required"),
  reason: IssueReasonSchema,
  note: z.string().trim().min(5, "Add a brief factual detail").max(500),
  companyWebsite: z.string().max(120).optional(),
});
export type IssueReportInput = z.infer<typeof IssueReportInputSchema>;

export const IssueReportSchema = IssueReportInputSchema.extend({
  id: z.string().min(1),
  createdAt: z.string().datetime(),
  status: z.enum(["open", "resolved"]),
});
export type IssueReport = z.infer<typeof IssueReportSchema>;

export const PlaceReviewInputSchema = z.object({
  authorName: z
    .string()
    .trim()
    .min(2, "Your name must be at least 2 characters")
    .max(60),
  rating: z.number().int().min(1).max(5),
  dishOrdered: z.string().trim().max(120).optional(),
  comment: z
    .string()
    .trim()
    .min(5, "Add a brief tasting or visit note")
    .max(600),
  menuPhotoUrl: OptionalSafeHttpsUrlSchema,
  companyWebsite: z.string().max(120).optional(),
});
export type PlaceReviewInput = z.infer<typeof PlaceReviewInputSchema>;

export const PlaceReviewSchema = PlaceReviewInputSchema.extend({
  id: z.string().min(1),
  placeId: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type PlaceReview = z.infer<typeof PlaceReviewSchema>;

export const SyncDeltaSchema = z.object({
  version: z.number().int().min(0),
  updated: z.array(PlaceSchema),
  deletedIds: z.array(z.string()),
});
export type SyncDelta = z.infer<typeof SyncDeltaSchema>;

export function formatPriceTier(priceTier: PriceTier): string {
  return "€".repeat(priceTier);
}
