import { randomUUID } from 'node:crypto';
import { cloneDefaultWorkspace } from './seedData.js';

/** Keys that belong to a single org workspace (not users/sessions/orgs). */
export const WORKSPACE_STATE_KEYS = [
  'profile',
  'settings',
  'compliances',
  'alerts',
  'guidance',
  'schemes',
  'loans',
  'documents',
  'assistantHistory',
  'storageLimitBytes',
  'lastSchemesScanAt',
  'lastLoansComparedAt',
];

const MIGRATED_ORG_ID = 'org-migrated';

function ensureArrays(store) {
  if (!Array.isArray(store.users)) {
    store.users = [];
  }
  if (!Array.isArray(store.sessions)) {
    store.sessions = [];
  }
  if (!Array.isArray(store.organizations)) {
    store.organizations = [];
  }
  if (!Array.isArray(store.organizationMembers)) {
    store.organizationMembers = [];
  }
  if (!store.workspaces || typeof store.workspaces !== 'object' || Array.isArray(store.workspaces)) {
    store.workspaces = {};
  }
}

/**
 * Migrate legacy flat store (single global workspace) to org-scoped workspaces.
 * @returns {boolean} true if the store was modified
 */
export function migrateStoreIfNeeded(store) {
  ensureArrays(store);
  let changed = false;

  const wsKeysPresent = WORKSPACE_STATE_KEYS.some((k) => Object.prototype.hasOwnProperty.call(store, k));
  const hasWorkspaces =
    store.workspaces &&
    typeof store.workspaces === 'object' &&
    !Array.isArray(store.workspaces) &&
    Object.keys(store.workspaces).length > 0;

  if (!hasWorkspaces && wsKeysPresent) {
    const slice = {};
    for (const key of WORKSPACE_STATE_KEYS) {
      if (Object.prototype.hasOwnProperty.call(store, key)) {
        slice[key] = store[key];
        delete store[key];
        changed = true;
      }
    }
    store.workspaces[MIGRATED_ORG_ID] = slice;
    const label = slice.profile?.companyName || 'Primary workspace';
    store.organizations.push({
      id: MIGRATED_ORG_ID,
      name: String(label).slice(0, 120),
      type: 'team',
      createdAt: new Date().toISOString(),
    });
    for (const u of store.users) {
      if (!store.organizationMembers.some((m) => m.orgId === MIGRATED_ORG_ID && m.userId === u.id)) {
        store.organizationMembers.push({ orgId: MIGRATED_ORG_ID, userId: u.id, role: 'owner' });
      }
    }
    changed = true;
  }

  if (hasWorkspaces && (!store.organizations || store.organizations.length === 0)) {
    const firstOrgId = Object.keys(store.workspaces)[0];
    if (firstOrgId) {
      const slice = store.workspaces[firstOrgId];
      store.organizations.push({
        id: firstOrgId,
        name: slice?.profile?.companyName || 'Workspace',
        type: 'team',
        createdAt: new Date().toISOString(),
      });
      for (const u of store.users) {
        if (!store.organizationMembers.some((m) => m.orgId === firstOrgId && m.userId === u.id)) {
          store.organizationMembers.push({ orgId: firstOrgId, userId: u.id, role: 'owner' });
        }
      }
      changed = true;
    }
  }

  for (const session of store.sessions) {
    const orgId = pickDefaultOrgIdForUser(store, session.userId);
    if (orgId && !session.activeOrgId) {
      session.activeOrgId = orgId;
      changed = true;
    }
    if (session.activeOrgId && !membershipFor(store, session.userId, session.activeOrgId)) {
      session.activeOrgId = pickDefaultOrgIdForUser(store, session.userId);
      changed = true;
    }
  }

  return changed;
}

export function membershipFor(store, userId, orgId) {
  return store.organizationMembers.find((m) => m.userId === userId && m.orgId === orgId) || null;
}

export function membershipsForUser(store, userId) {
  return store.organizationMembers.filter((m) => m.userId === userId);
}

export function pickDefaultOrgIdForUser(store, userId) {
  const members = membershipsForUser(store, userId);
  if (members.length === 0) {
    return null;
  }
  const personal = members.find((m) => {
    const org = store.organizations.find((o) => o.id === m.orgId);
    return org?.type === 'personal';
  });
  return personal?.orgId || members[0].orgId;
}

export function resolveSessionOrgContext(store, user, session) {
  const members = membershipsForUser(store, user.id);
  if (members.length === 0) {
    return null;
  }
  const allowed = new Set(members.map((m) => m.orgId));
  let orgId =
    session.activeOrgId && allowed.has(session.activeOrgId) ? session.activeOrgId : pickDefaultOrgIdForUser(store, user.id);
  if (!orgId || !allowed.has(orgId)) {
    orgId = members[0].orgId;
  }
  const workspace = store.workspaces?.[orgId];
  if (!workspace) {
    return null;
  }
  const membership = members.find((m) => m.orgId === orgId);
  return {
    orgId,
    workspace,
    role: membership?.role || 'member',
  };
}

export function getWorkspaceMutable(store, orgId) {
  if (!store.workspaces?.[orgId]) {
    throw new Error('Workspace not found for organization.');
  }
  return store.workspaces[orgId];
}

export function buildOrganizationListPayload(store, userId, activeOrgId) {
  const members = membershipsForUser(store, userId);
  const organizations = members.map((m) => {
    const org = store.organizations.find((o) => o.id === m.orgId);
    return {
      id: m.orgId,
      name: org?.name || 'Workspace',
      type: org?.type || 'team',
      role: m.role,
    };
  });
  const active =
    organizations.find((o) => o.id === activeOrgId) || organizations[0] || null;
  return {
    organizations,
    activeOrgId: active?.id || activeOrgId,
    activeOrganization: active,
  };
}

export function canManageOrgMembers(role) {
  return role === 'owner' || role === 'admin';
}

export function createPersonalOrgForNewUser(draft, { userId, displayName }) {
  ensureArrays(draft);
  const orgId = `org-${randomUUID().replace(/-/g, '')}`;
  const name = `${String(displayName || 'User').slice(0, 60)}'s workspace`.slice(0, 120);
  draft.organizations.push({
    id: orgId,
    name,
    type: 'personal',
    createdAt: new Date().toISOString(),
  });
  draft.organizationMembers.push({ orgId, userId, role: 'owner' });
  draft.workspaces[orgId] = cloneDefaultWorkspace();
  return orgId;
}

export function createTeamOrgForUser(draft, { ownerUserId, name }) {
  ensureArrays(draft);
  const orgId = `org-${randomUUID().replace(/-/g, '')}`;
  const trimmed = String(name || '').trim().slice(0, 120) || 'Team workspace';
  draft.organizations.push({
    id: orgId,
    name: trimmed,
    type: 'team',
    createdAt: new Date().toISOString(),
  });
  draft.organizationMembers.push({ orgId, userId: ownerUserId, role: 'owner' });
  draft.workspaces[orgId] = cloneDefaultWorkspace();
  return orgId;
}
