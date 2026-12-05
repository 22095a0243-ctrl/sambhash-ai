export const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "CALL_BACK",
  "BOOKED",
  "WON",
  "LOST",
  "DO_NOT_CALL",
] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatusValue, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  INTERESTED: "Interested",
  CALL_BACK: "Call back",
  BOOKED: "Booked",
  WON: "Won",
  LOST: "Lost",
  DO_NOT_CALL: "Do-not-call",
};

export const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

export function normalizeToE164(value: string, defaultCountryCode = "+91"): string | null {
  const input = value.trim();
  if (!input) return null;
  const rawDigits = input.replace(/\D/g, "");
  if (!rawDigits) return null;

  let candidate: string;
  if (input.startsWith("+")) {
    candidate = `+${rawDigits}`;
  } else if (input.startsWith("00")) {
    candidate = `+${rawDigits.slice(2)}`;
  } else {
    const countryDigits = defaultCountryCode.replace(/\D/g, "");
    const localDigits = rawDigits.startsWith("0") ? rawDigits.slice(1) : rawDigits;
    if (countryDigits && localDigits.length === 10) {
      candidate = `+${countryDigits}${localDigits}`;
    } else if (countryDigits && rawDigits.startsWith(countryDigits) && rawDigits.length >= 11) {
      candidate = `+${rawDigits}`;
    } else {
      candidate = `+${rawDigits}`;
    }
  }

  return E164_PATTERN.test(candidate) ? candidate : null;
}
