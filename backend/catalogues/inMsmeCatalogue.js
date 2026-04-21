import { defaultWorkspaceState } from '../seedData.js';

function sliceFromSeed() {
  return {
    compliances: structuredClone(defaultWorkspaceState.compliances),
    alerts: structuredClone(defaultWorkspaceState.alerts),
    guidance: structuredClone(defaultWorkspaceState.guidance),
    schemes: structuredClone(defaultWorkspaceState.schemes),
    loans: structuredClone(defaultWorkspaceState.loans),
  };
}

/** India MSME demo catalogue (matches bundled seed.json). */
export const inMsmeCatalogue = sliceFromSeed();
