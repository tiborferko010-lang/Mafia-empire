export const ROLE = Object.freeze({
  OWNER: "owner", DEPUTY_OWNER: "deputy_owner", ADMIN: "administrator",
  MODERATOR: "moderator", PLAYER: "player",
});

export const ROLE_PRESENTATION = Object.freeze({
  [ROLE.OWNER]: Object.freeze({ label: "Majiteľ", color: "#ef4444", priority: 100 }),
  [ROLE.DEPUTY_OWNER]: Object.freeze({ label: "Zástupca majiteľa", color: "#a855f7", priority: 80 }),
  [ROLE.ADMIN]: Object.freeze({ label: "Administrátor", color: "#3b82f6", priority: 60 }),
  [ROLE.MODERATOR]: Object.freeze({ label: "Moderátor", color: "#22c55e", priority: 40 }),
  [ROLE.PLAYER]: Object.freeze({ label: "Hráč", color: null, priority: 0 }),
});

export const PERMISSION = Object.freeze({
  VIEW_OWNER_PANEL: "owner_panel:view",
  VIEW_TEAM: "team:view",
  MANAGE_PLAYERS: "players:manage",
  MODERATE_CHAT: "chat:moderate",
  MANAGE_REPORTS: "reports:manage",
  MANAGE_EVENTS: "events:manage",
  MANAGE_ECONOMY: "economy:manage",
  MANAGE_CONTENT: "content:manage",
  MANAGE_ANNOUNCEMENTS: "announcements:manage",
  MANAGE_GLOBAL_SETTINGS: "settings:manage",
  ASSIGN_TEAM_ROLES: "team:roles:assign",
  RESET_WORLD: "world:reset",
  RESTORE_BACKUP: "world:restore",
});

// These capabilities are permanently owner-only; they cannot be delegated.
export const OWNER_ONLY_PERMISSIONS = Object.freeze([
  PERMISSION.MANAGE_GLOBAL_SETTINGS,
  PERMISSION.ASSIGN_TEAM_ROLES,
  PERMISSION.RESET_WORLD,
  PERMISSION.RESTORE_BACKUP,
]);

// Owner can grant/revoke any of these per team member, independently of their base role.
export const DELEGABLE_PERMISSIONS = Object.freeze([
  PERMISSION.VIEW_OWNER_PANEL,
  PERMISSION.VIEW_TEAM,
  PERMISSION.MANAGE_PLAYERS,
  PERMISSION.MODERATE_CHAT,
  PERMISSION.MANAGE_REPORTS,
  PERMISSION.MANAGE_EVENTS,
  PERMISSION.MANAGE_ECONOMY,
  PERMISSION.MANAGE_CONTENT,
  PERMISSION.MANAGE_ANNOUNCEMENTS,
]);

const grants = Object.freeze({
  [ROLE.OWNER]: new Set(Object.values(PERMISSION)),
  [ROLE.DEPUTY_OWNER]: new Set([
    PERMISSION.VIEW_OWNER_PANEL, PERMISSION.VIEW_TEAM, PERMISSION.MANAGE_PLAYERS,
    PERMISSION.MODERATE_CHAT, PERMISSION.MANAGE_REPORTS, PERMISSION.MANAGE_EVENTS,
  ]),
  [ROLE.ADMIN]: new Set([
    PERMISSION.MANAGE_PLAYERS, PERMISSION.MODERATE_CHAT, PERMISSION.MANAGE_REPORTS,
  ]),
  [ROLE.MODERATOR]: new Set([PERMISSION.MODERATE_CHAT, PERMISSION.MANAGE_REPORTS]),
  [ROLE.PLAYER]: new Set(),
});

export function resolveRole(account, ownerAccountId) {
  if (!account?.id) return ROLE.PLAYER;
  if (ownerAccountId && account.id === ownerAccountId) return ROLE.OWNER;
  return Object.hasOwn(grants, account.role) && account.role !== ROLE.OWNER
    ? account.role : ROLE.PLAYER;
}

export function effectivePermissions(account, ownerAccountId) {
  const role = resolveRole(account, ownerAccountId);
  if (role === ROLE.OWNER) return new Set(Object.values(PERMISSION));
  const result = new Set(grants[role]);
  const overrides = account?.permissionOverrides ?? {};
  for (const permission of overrides.grants ?? []) {
    if (DELEGABLE_PERMISSIONS.includes(permission)) result.add(permission);
  }
  for (const permission of overrides.denies ?? []) {
    if (DELEGABLE_PERMISSIONS.includes(permission)) result.delete(permission);
  }
  return result;
}

export function can(account, permission, ownerAccountId) {
  if (OWNER_ONLY_PERMISSIONS.includes(permission) &&
      resolveRole(account, ownerAccountId) !== ROLE.OWNER) return false;
  return effectivePermissions(account, ownerAccountId).has(permission);
}

export function requirePermission(account, permission, ownerAccountId) {
  if (!can(account, permission, ownerAccountId)) {
    const error = new Error("Na túto operáciu nemáš oprávnenie.");
    error.statusCode = 403;
    throw error;
  }
}

export function validatePermissionOverrides(overrides = {}) {
  const grantsList = overrides.grants ?? [];
  const deniesList = overrides.denies ?? [];
  if (!Array.isArray(grantsList) || !Array.isArray(deniesList)) {
    throw new TypeError("Oprávnenia musia byť zoznamy.");
  }
  for (const permission of [...grantsList, ...deniesList]) {
    if (!DELEGABLE_PERMISSIONS.includes(permission)) {
      throw new Error("Toto oprávnenie nemožno prideliť ani odobrať tímovému členovi.");
    }
  }
  return {
    grants: [...new Set(grantsList)],
    denies: [...new Set(deniesList)],
  };
}

export function assertPermissionOverrides(actor, target, overrides, ownerAccountId) {
  requirePermission(actor, PERMISSION.ASSIGN_TEAM_ROLES, ownerAccountId);
  if (!target?.id || target.id === ownerAccountId) {
    throw new Error("Oprávnenia majiteľa nemožno meniť cez správu tímu.");
  }
  if (![ROLE.DEPUTY_OWNER, ROLE.ADMIN, ROLE.MODERATOR].includes(resolveRole(target, ownerAccountId))) {
    throw new Error("Vlastné oprávnenia možno nastavovať iba členom tímu.");
  }
  return validatePermissionOverrides(overrides);
}

export function assertRoleAssignment(actor, target, nextRole, ownerAccountId) {
  requirePermission(actor, PERMISSION.ASSIGN_TEAM_ROLES, ownerAccountId);
  if (!Object.values(ROLE).includes(nextRole)) throw new TypeError("Neznáma tímová rola.");
  if (target?.id === ownerAccountId) throw new Error("Účet majiteľa nemožno meniť cez správu tímu.");
  if (nextRole === ROLE.OWNER) throw new Error("Rolu majiteľa nemožno prideliť cez tímový panel.");
  return true;
}

export function assertWorldReset(actor, ownerAccountId) {
  requirePermission(actor, PERMISSION.RESET_WORLD, ownerAccountId);
  if (resolveRole(actor, ownerAccountId) !== ROLE.OWNER) {
    throw new Error("Reset sveta môže vykonať iba majiteľ.");
  }
  return true;
}
