/**
 * Maps each department user role (user.department) to the list of
 * cost-center codes that belong to that department.
 * Used to filter CAPEX items for department-level views.
 */
export const DEPT_COST_CENTERS: Record<string, string[]> = {
  "R&D":         ["2330001"],
  "QC":          ["2324400"],
  "Production":  ["2321101","2321102","2321202","2322101","2322102","2322104","2323101","2323103"],
  "Maintenance": ["2324001"],
  "Warehouse":   ["2324100"],
  "Calibration": ["2324003"],
  "Operations":  ["2360001","2360002"],
};

/** Returns the cost-center codes for a given department name, or null if unknown. */
export function costCentersForDept(department: string | null | undefined): string[] | null {
  if (!department) return null;
  return DEPT_COST_CENTERS[department] ?? null;
}

/** Returns true if a CAPEX item belongs to the given department. */
export function itemBelongsToDept(
  item: { costCenterCode?: string | null; category?: string | null },
  department: string | null | undefined
): boolean {
  if (!department) return true;
  const ccs = costCentersForDept(department);
  if (ccs) {
    // Primary: match by cost center code
    return !!item.costCenterCode && ccs.includes(item.costCenterCode);
  }
  // Fallback: legacy category matching (e.g. "Lab Equipment", "Machinery & Equipment")
  return item.category === department;
}
