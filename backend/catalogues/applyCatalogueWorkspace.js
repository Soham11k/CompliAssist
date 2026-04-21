import { isIndiaMsmeCatalogue, normalizeComplianceRegion } from '../../shared/complianceRegion.js';
import { genericSmeCatalogue } from './genericSmeCatalogue.js';
import { inMsmeCatalogue } from './inMsmeCatalogue.js';

function deepClone(value) {
  return structuredClone(value);
}

/**
 * @param {string} regionId
 * @returns {{ compliances: unknown[]; alerts: unknown[]; guidance: object; schemes: unknown[]; loans: unknown[] }}
 */
export function getCatalogueWorkspace(regionId) {
  const id = normalizeComplianceRegion(regionId);
  return isIndiaMsmeCatalogue(id) ? inMsmeCatalogue : genericSmeCatalogue;
}

/**
 * Replace catalogue slices on a single workspace object (mutates workspace).
 */
export function applyCatalogueWorkspace(workspace, regionId) {
  const slice = getCatalogueWorkspace(regionId);
  workspace.compliances = deepClone(slice.compliances);
  workspace.alerts = deepClone(slice.alerts);
  workspace.guidance = deepClone(slice.guidance);
  workspace.schemes = deepClone(slice.schemes);
  workspace.loans = deepClone(slice.loans);
  workspace.lastSchemesScanAt = null;
  workspace.lastLoansComparedAt = null;
}
