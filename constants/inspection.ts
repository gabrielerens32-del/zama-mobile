import { Brand } from "./brand";

// Inspection rules shown in the app. The server enforces the same rules
// (functions/src/inspections.ts); these only decide what the screens display.

export const INSPECTION_FEE = 50; // N$, includes transport, all of it goes to the agent

export type InspectionKind = "device" | "furniture";

const DEVICE_CATEGORIES = ["Electronics", "Phones", "Laptops"];
const FURNITURE_CATEGORIES = ["Furniture"];

export function inspectionKindFor(category?: string): InspectionKind | null {
  if (category && DEVICE_CATEGORIES.includes(category)) return "device";
  if (category && FURNITURE_CATEGORIES.includes(category)) return "furniture";
  return null;
}

export const CHECKLISTS: Record<InspectionKind, { key: string; label: string }[]> = {
  device: [
    { key: "powers_on", label: "Powers on and starts up" },
    { key: "screen_condition", label: "Screen is in the condition described" },
    { key: "battery_charging", label: "Battery holds charge and it charges" },
    { key: "buttons_ports", label: "Buttons and ports work" },
    { key: "no_water_damage", label: "No signs of water damage" },
    { key: "serial_matches_listing", label: "Serial number / model matches the listing" },
    { key: "accessories_as_listed", label: "Accessories are as listed" },
    { key: "software_works", label: "Software works and is not locked" },
  ],
  furniture: [
    { key: "structure_sturdy", label: "Structure is sturdy" },
    { key: "no_major_damage", label: "No major damage or cracks" },
    { key: "surface_condition", label: "Surface and upholstery as described" },
    { key: "moving_parts_work", label: "Doors, drawers and hinges work" },
    { key: "clean_no_pests", label: "Clean, with no pests or mould" },
    { key: "dimensions_as_listed", label: "Size matches the listing" },
    { key: "assembly_complete", label: "Complete, with nothing missing" },
  ],
};

export const STATUS_LABEL: Record<string, string> = {
  INSPECTION_REQUESTED: "Requested",
  AGENT_ASSIGNED: "Agent assigned",
  INSPECTION_IN_PROGRESS: "Inspection in progress",
  INSPECTED: "Inspected",
  INSPECTION_EXPIRED: "Inspection expired",
  INSPECTION_CANCELLED: "Cancelled",
};

// An inspection records what the agent found. There is no pass or fail: the
// buyer reads the findings and decides for themselves.
export type CheckValue = "as_described" | "minor_issue" | "major_issue" | "na";

export const FINDING_LABEL: Record<CheckValue, string> = {
  as_described: "As described",
  minor_issue: "Minor issue",
  major_issue: "Major issue",
  na: "N/A",
};

export const FINDING_MARK: Record<CheckValue, string> = {
  as_described: "✓",
  minor_issue: "!",
  major_issue: "✗",
  na: "–",
};

export const FINDING_COLOR: Record<CheckValue, string> = {
  as_described: Brand.color.success,
  minor_issue: Brand.color.warning,
  major_issue: Brand.color.error,
  na: Brand.color.outline,
};

export const INSPECTION_DISCLAIMER =
  "An inspection describes the item's condition when the agent saw it. It is not a guarantee of quality. Read the report and decide for yourself whether you are happy to buy.";

// "2 minor issues, 1 major issue", or "No issues noted".
export function issueSummary(minor = 0, major = 0): string {
  const parts: string[] = [];
  if (major > 0) parts.push(`${major} major issue${major === 1 ? "" : "s"}`);
  if (minor > 0) parts.push(`${minor} minor issue${minor === 1 ? "" : "s"}`);
  return parts.length ? parts.join(", ") : "No issues noted";
}

// The reference a buyer quotes when paying the inspection fee by EFT.
export function inspectionPaymentReference(inspectionId: string): string {
  return `ZAMA-INSP-${inspectionId.slice(-6).toUpperCase()}`;
}
