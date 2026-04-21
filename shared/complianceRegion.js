/**
 * Workspace compliance packs. `catalogue` selects which rule/content bundle applies.
 * Only IN_MSME is fully implemented; others get transparent UI + assistant disclaimers.
 */

export const COMPLIANCE_REGIONS = [
  {
    id: 'IN',
    label: 'India — MSME, GST, Udyam (full demo catalogue)',
    currency: 'INR',
    catalogue: 'IN_MSME',
  },
  {
    id: 'GB',
    label: 'United Kingdom',
    currency: 'GBP',
    catalogue: 'GENERIC',
  },
  {
    id: 'EU',
    label: 'European Union (generic MSME)',
    currency: 'EUR',
    catalogue: 'GENERIC',
  },
  {
    id: 'SG',
    label: 'Singapore',
    currency: 'SGD',
    catalogue: 'GENERIC',
  },
  {
    id: 'US',
    label: 'United States',
    currency: 'USD',
    catalogue: 'GENERIC',
  },
  {
    id: 'AU',
    label: 'Australia',
    currency: 'AUD',
    catalogue: 'GENERIC',
  },
];

const REGION_IDS = new Set(COMPLIANCE_REGIONS.map((r) => r.id));

export function normalizeComplianceRegion(raw) {
  const id = String(raw ?? 'IN')
    .trim()
    .toUpperCase();
  return REGION_IDS.has(id) ? id : 'IN';
}

export function getComplianceRegion(regionId) {
  const id = normalizeComplianceRegion(regionId);
  return COMPLIANCE_REGIONS.find((r) => r.id === id) || COMPLIANCE_REGIONS[0];
}

export function isIndiaMsmeCatalogue(regionId) {
  return getComplianceRegion(regionId).catalogue === 'IN_MSME';
}
