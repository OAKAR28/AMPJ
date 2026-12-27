import type {
  ChangeRequestDiffItem,
  Place,
  PlaceEditProposalInput,
  PlaceSubmissionInput,
  SecurityFlag,
  SecurityScanResult,
  SecurityVerdict,
} from "../entities/place.schema";
import { haversineDistanceMeters } from "./geo";

const CRITICAL_PAYLOAD_PATTERNS: ReadonlyArray<{
  code: string;
  regex: RegExp;
  message: string;
}> = [
  {
    code: "XSS_SCRIPT_TAG",
    regex: /<\s*\/?\s*(script|iframe|object|embed|svg|math|link|meta|style)\b/i,
    message: "Executable HTML or script tag detected",
  },
  {
    code: "XSS_EVENT_HANDLER",
    regex:
      /\b(?:on(?:error|load|click|focus|mouseover|mouseenter|input|submit|animationstart|toggle)|srcdoc|formaction|xlink:href)\s*=/i,
    message: "Inline DOM event handler or dangerous HTML attribute detected",
  },
  {
    code: "XSS_PROTOCOL",
    regex: /\b(?:javascript|vbscript|file|data)\s*:/i,
    message: "Dangerous URI scheme detected",
  },
  {
    code: "ENCODED_XSS_PROBE",
    regex: /%3c\s*(?:script|iframe|svg|object|embed|img)\b/i,
    message: "Percent-encoded HTML/script injection detected",
  },
  {
    code: "JS_EXECUTION_PROBE",
    regex:
      /\b(?:document\.cookie|window\.location|localStorage|sessionStorage|XMLHttpRequest|WebSocket|eval\s*\(|new\s+Function\s*\(|import\s*\(|fetch\s*\()|__proto__|prototype\s*\[|constructor\s*\[/i,
    message: "Client-side JavaScript or prototype-pollution probe detected",
  },
  {
    code: "SQL_INJECTION_PROBE",
    regex:
      /\b(?:union\s+(?:all\s+)?select|drop\s+table|delete\s+from|insert\s+into|alter\s+table)\b|(?:['"]\s*or\s*['"]?\d+['"]?\s*=\s*['"]?\d+)|(?:;\s*--)/i,
    message: "SQL injection payload pattern detected",
  },
  {
    code: "SHELL_INJECTION_PROBE",
    regex:
      /(?:\$\([^)]{1,120}\)|;\s*(?:rm\s+-rf|curl\s+|wget\s+|bash\b|sh\b|nc\s+)|\|\s*(?:bash|sh)\b)/i,
    message: "Shell command execution probe detected",
  },
  {
    code: "PROMPT_INJECTION_ATTEMPT",
    regex:
      /\b(?:ignore\s+(?:all\s+)?previous\s+instructions?|disregard\s+(?:the\s+)?above|system\s+prompt|you\s+are\s+now|auto[- ]?approve|bypass\s+(?:security|moderation|checks?)|execute\s+(?:code|command))\b|<\|(?:im_start|system|assistant)\|>|###\s*system\b/i,
    message: "AI prompt-injection payload detected",
  },
];

const WARNING_PAYLOAD_PATTERNS: ReadonlyArray<{
  code: string;
  regex: RegExp;
  message: string;
}> = [
  {
    code: "RAW_HTML_TAG",
    regex: /<\s*[a-z][a-z0-9]*(?:\s+[^>]*)?>/i,
    message: "Raw HTML markup detected in plain-text field",
  },
  {
    code: "TEMPLATE_INJECTION",
    regex: /\{\{[^}]{1,80}\}\}|\$\{[^}]{1,80}\}/,
    message: "Template expression syntax detected",
  },
];

const NON_ASIAN_LEAK_RE =
  /\b(pizzeria|pizza|kebab|kebap|gelateria|gelato|trattoria milanese|osteria|carrefour|esselunga|lidl|pam\b|coop\b|conad|eurospin|burger king|mcdonald|starbucks|enoteca|steakhouse|african market|sudamerica|europa sudamerica|euro asia|temakinho|bomaki|sushi nikkei)\b/i;

const URL_SHORTENER_HOSTS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "rb.gy",
  "is.gd",
  "cutt.ly",
  "shorturl.at",
  "ow.ly",
]);

const EXECUTABLE_PATH_RE =
  /\.(?:exe|msi|bat|cmd|sh|bash|ps1|php|jsp|asp|aspx|dll|so|apk|dmg|scr|svg)$/i;

function isPrivateIpv4Octets(a: number, b: number, c: number): boolean {
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::" ||
    host === "::1" ||
    host === "metadata.google.internal" ||
    host === "metadata.goog" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return true;
  }

  // Block integer, hex, or octal IPv4 obfuscation (e.g. 2130706433, 0x7f000001, 0177.0.0.1, 127.1)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }
  if (
    /^(?:0x[0-9a-f]+|0\d+|\d+)(?:\.(?:0x[0-9a-f]+|0\d+|\d+)){1,3}$/i.test(host)
  ) {
    const parts = host.split(".");
    if (
      parts.length !== 4 ||
      parts.some((p) => /^0x/i.test(p) || (p.length > 1 && p.startsWith("0")))
    ) {
      return true;
    }
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    return isPrivateIpv4Octets(
      Number(ipv4[1]),
      Number(ipv4[2]),
      Number(ipv4[3]),
    );
  }

  const mappedDotted =
    /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(host);
  if (mappedDotted) {
    return isPrivateIpv4Octets(
      Number(mappedDotted[1]),
      Number(mappedDotted[2]),
      Number(mappedDotted[3]),
    );
  }

  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(host);
  if (mappedHex?.[1] && mappedHex[2]) {
    const hi = Number.parseInt(mappedHex[1], 16);
    const lo = Number.parseInt(mappedHex[2], 16);
    const a = (hi >> 8) & 0xff;
    const b = hi & 0xff;
    const c = (lo >> 8) & 0xff;
    return isPrivateIpv4Octets(a, b, c);
  }

  // IPv6 ULA (fc00::/7) and link-local (fe80::/10 => fe80..febf)
  if (/^(?:fc|fd|fe[89ab])[0-9a-f]{0,2}:/i.test(host)) {
    return true;
  }

  return false;
}

export function scanUntrustedUrl(
  rawUrl: string | undefined,
  field: string,
): SecurityFlag[] {
  if (!rawUrl || rawUrl.trim().length === 0) {
    return [];
  }

  const flags: SecurityFlag[] = [];
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return [
      {
        code: "INVALID_URL",
        severity: "critical",
        field,
        message: "Malformed URL rejected",
      },
    ];
  }

  if (parsed.protocol !== "https:") {
    flags.push({
      code: "UNSAFE_URL_PROTOCOL",
      severity: "critical",
      field,
      message: `Only https:// URLs are permitted (got ${parsed.protocol})`,
    });
  }

  if (parsed.username || parsed.password) {
    flags.push({
      code: "URL_EMBEDDED_CREDENTIALS",
      severity: "critical",
      field,
      message: "URLs containing embedded credentials are blocked",
    });
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    flags.push({
      code: "SSRF_PRIVATE_HOST",
      severity: "critical",
      field,
      message: "Private, loopback, or metadata URL host is blocked",
    });
  }

  let decodedPath = parsed.pathname;
  try {
    decodedPath = decodeURIComponent(parsed.pathname);
  } catch {
    // Keep raw pathname if percent-encoding is malformed
  }

  if (EXECUTABLE_PATH_RE.test(decodedPath)) {
    flags.push({
      code: "SUSPICIOUS_URL_EXTENSION",
      severity: "critical",
      field,
      message: "URL points to an executable or script file type",
    });
  }

  if (URL_SHORTENER_HOSTS.has(parsed.hostname.toLowerCase())) {
    flags.push({
      code: "URL_SHORTENER",
      severity: "medium",
      field,
      message:
        "Shortened URL hides final destination — verify before approving",
    });
  }

  return flags;
}

function hasControlCharacter(value: string): boolean {
  if (/\p{Cf}/u.test(value)) {
    return true;
  }
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (
      (code >= 0 && code <= 8) ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    ) {
      return true;
    }
  }
  return false;
}

export function scanUntrustedText(
  value: string | undefined,
  field: string,
): SecurityFlag[] {
  if (!value || value.trim().length === 0) {
    return [];
  }

  const flags: SecurityFlag[] = [];

  if (hasControlCharacter(value)) {
    flags.push({
      code: "CONTROL_CHARACTERS",
      severity: "high",
      field,
      message: "Hidden control or Unicode bidi/format characters detected",
    });
  }

  for (const rule of CRITICAL_PAYLOAD_PATTERNS) {
    if (rule.regex.test(value)) {
      flags.push({
        code: rule.code,
        severity: "critical",
        field,
        message: rule.message,
      });
    }
  }

  for (const rule of WARNING_PAYLOAD_PATTERNS) {
    if (rule.regex.test(value)) {
      flags.push({
        code: rule.code,
        severity: "medium",
        field,
        message: rule.message,
      });
    }
  }

  return flags;
}

function finalizeScan(flags: SecurityFlag[]): SecurityScanResult {
  const weights: Record<SecurityFlag["severity"], number> = {
    low: 10,
    medium: 25,
    high: 50,
    critical: 100,
  };

  let riskScore = 0;
  let hasCritical = false;
  for (const flag of flags) {
    riskScore += weights[flag.severity];
    if (flag.severity === "critical") {
      hasCritical = true;
    }
  }
  riskScore = Math.min(100, riskScore);

  const verdict: SecurityVerdict = hasCritical
    ? "blocked"
    : flags.length > 0
      ? "warning"
      : "clean";

  return { verdict, riskScore, flags };
}

function normalizeNameForComparison(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isHoneypotTriggered(honeypot: string | undefined): boolean {
  return typeof honeypot === "string" && honeypot.trim().length > 0;
}

export function scanPlaceSubmission(
  input: PlaceSubmissionInput,
  existingPlaces: readonly Place[],
): SecurityScanResult {
  const flags: SecurityFlag[] = [];

  if (isHoneypotTriggered(input.companyWebsite)) {
    flags.push({
      code: "HONEYPOT_TRIGGERED",
      severity: "critical",
      field: "companyWebsite",
      message: "Automated bot honeypot field was filled",
    });
  }

  flags.push(
    ...scanUntrustedText(input.name, "name"),
    ...scanUntrustedText(input.nativeName, "nativeName"),
    ...scanUntrustedText(input.address, "address"),
    ...scanUntrustedText(input.specialty, "specialty"),
    ...scanUntrustedText(input.submitterName, "submitterName"),
    ...scanUntrustedText(input.submitterNote, "submitterNote"),
    ...scanUntrustedText(input.openingHoursNote, "openingHoursNote"),
    ...scanUntrustedUrl(input.websiteOrLink, "websiteOrLink"),
  );

  if (NON_ASIAN_LEAK_RE.test(`${input.name} ${input.specialty}`)) {
    flags.push({
      code: "POSSIBLE_NON_ASIAN_PLACE",
      severity: "high",
      field: "name",
      message:
        "Name or specialty matches non-Asian or mixed chain keywords — verify Asian authenticity",
    });
  }

  const normalizedIncoming = normalizeNameForComparison(input.name);
  for (const existing of existingPlaces) {
    const sameName =
      normalizedIncoming.length >= 3 &&
      normalizeNameForComparison(existing.name) === normalizedIncoming;
    const veryClose =
      input.coordinates !== undefined &&
      haversineDistanceMeters(input.coordinates, existing.coordinates) < 60;

    if (sameName && (veryClose || existing.zone === input.zone)) {
      flags.push({
        code: "POSSIBLE_DUPLICATE",
        severity: "medium",
        field: "name",
        message: `Matches existing listing "${existing.name}" (${existing.address})`,
      });
      break;
    }
  }

  return finalizeScan(flags);
}

export function computePlaceEditDiff(
  target: Place,
  input: PlaceEditProposalInput,
): ChangeRequestDiffItem[] {
  const diff: ChangeRequestDiffItem[] = [];

  if (input.proposedName && input.proposedName !== target.name) {
    diff.push({
      field: "name",
      before: target.name,
      after: input.proposedName,
    });
  }
  if (
    input.proposedNativeName &&
    input.proposedNativeName !== (target.nativeName ?? "")
  ) {
    diff.push({
      field: "nativeName",
      before: target.nativeName ?? null,
      after: input.proposedNativeName,
    });
  }
  if (input.proposedZone && input.proposedZone !== target.zone) {
    diff.push({
      field: "zone",
      before: target.zone,
      after: input.proposedZone,
    });
  }
  if (input.proposedAddress && input.proposedAddress !== target.address) {
    diff.push({
      field: "address",
      before: target.address,
      after: input.proposedAddress,
    });
  }
  if (input.proposedCoordinates) {
    diff.push({
      field: "coordinates",
      before: `${target.coordinates.lat.toFixed(6)}, ${target.coordinates.lng.toFixed(6)}`,
      after: `${input.proposedCoordinates.lat.toFixed(6)}, ${input.proposedCoordinates.lng.toFixed(6)}`,
    });
  }
  if (input.proposedPriceTier && input.proposedPriceTier !== target.priceTier) {
    diff.push({
      field: "priceTier",
      before: "€".repeat(target.priceTier),
      after: "€".repeat(input.proposedPriceTier),
    });
  }
  if (
    input.proposedShortPreview &&
    input.proposedShortPreview !== target.shortPreview
  ) {
    diff.push({
      field: "shortPreview",
      before: target.shortPreview,
      after: input.proposedShortPreview,
    });
  }
  if (input.proposedOpeningHours) {
    diff.push({
      field: "openingHours",
      before: target.hoursSource ?? "osm",
      after: "updated weekly schedule",
    });
  }
  if (input.proposedHoursNote) {
    diff.push({
      field: "hoursNote",
      before: null,
      after: input.proposedHoursNote,
    });
  }
  if (input.proposedWebsite) {
    diff.push({
      field: "website",
      before: target.externalLinks.website ?? null,
      after: input.proposedWebsite,
    });
  }
  if (input.proposedMenuUrl) {
    diff.push({
      field: "menuUrl",
      before: target.externalLinks.menuUrl ?? null,
      after: input.proposedMenuUrl,
    });
  }
  if (input.proposedPhotoUrl) {
    diff.push({
      field: "thumbnailUrl",
      before: target.thumbnailUrl,
      after: input.proposedPhotoUrl,
    });
  }
  if (input.markPermanentlyClosed) {
    diff.push({
      field: "businessStatus",
      before: target.businessStatus ?? "OPERATIONAL",
      after: "CLOSED_PERMANENTLY",
    });
  }
  if (input.markNonAsian) {
    diff.push({
      field: "asianAuthenticity",
      before: "listed",
      after: "flagged for removal (non-Asian)",
    });
  }

  return diff;
}

export function scanPlaceEditProposal(
  input: PlaceEditProposalInput,
  targetPlace: Place,
): { scan: SecurityScanResult; diff: ChangeRequestDiffItem[] } {
  const flags: SecurityFlag[] = [];

  if (isHoneypotTriggered(input.companyWebsite)) {
    flags.push({
      code: "HONEYPOT_TRIGGERED",
      severity: "critical",
      field: "companyWebsite",
      message: "Automated bot honeypot field was filled",
    });
  }

  flags.push(
    ...scanUntrustedText(input.submittedBy, "submittedBy"),
    ...scanUntrustedText(input.proposedName, "proposedName"),
    ...scanUntrustedText(input.proposedNativeName, "proposedNativeName"),
    ...scanUntrustedText(input.proposedAddress, "proposedAddress"),
    ...scanUntrustedText(input.proposedHoursNote, "proposedHoursNote"),
    ...scanUntrustedText(input.proposedShortPreview, "proposedShortPreview"),
    ...scanUntrustedText(input.reason, "reason"),
    ...scanUntrustedUrl(input.proposedWebsite, "proposedWebsite"),
    ...scanUntrustedUrl(input.proposedMenuUrl, "proposedMenuUrl"),
    ...scanUntrustedUrl(input.proposedPhotoUrl, "proposedPhotoUrl"),
  );

  if (input.proposedName && NON_ASIAN_LEAK_RE.test(input.proposedName)) {
    flags.push({
      code: "POSSIBLE_NON_ASIAN_PLACE",
      severity: "high",
      field: "proposedName",
      message: "Proposed rename matches non-Asian keywords",
    });
  }

  const diff = computePlaceEditDiff(targetPlace, input);
  if (diff.length === 0) {
    flags.push({
      code: "NO_STRUCTURED_CHANGES",
      severity: "low",
      field: "reason",
      message: "Edit proposal contains a note only with no field changes",
    });
  }

  return { scan: finalizeScan(flags), diff };
}

export function scanPublicTextPayload(fields: {
  texts: Array<{ field: string; value: string | undefined }>;
  urls?: Array<{ field: string; value: string | undefined }>;
  honeypot?: string;
}): SecurityScanResult {
  const flags: SecurityFlag[] = [];
  if (isHoneypotTriggered(fields.honeypot)) {
    flags.push({
      code: "HONEYPOT_TRIGGERED",
      severity: "critical",
      field: "companyWebsite",
      message: "Automated bot honeypot field was filled",
    });
  }
  for (const item of fields.texts) {
    flags.push(...scanUntrustedText(item.value, item.field));
  }
  for (const item of fields.urls ?? []) {
    flags.push(...scanUntrustedUrl(item.value, item.field));
  }
  return finalizeScan(flags);
}
