import test from "node:test";
import assert from "node:assert/strict";
import {
  ROLE, PERMISSION, resolveRole, can, assertRoleAssignment, assertWorldReset,
  assertPermissionOverrides, effectivePermissions, DELEGABLE_PERMISSIONS,
} from "../src/rbac.js";

const ownerId = "account-owner";
const owner = { id: ownerId, role: ROLE.PLAYER };
const deputy = { id: "account-deputy", role: ROLE.DEPUTY_OWNER };
const admin = { id: "account-admin", role: ROLE.ADMIN };
const moderator = { id: "account-mod", role: ROLE.MODERATOR };
const player = { id: "account-player", role: ROLE.PLAYER };

test("owner identity comes from trusted server configuration", () => {
  assert.equal(resolveRole(owner, ownerId), ROLE.OWNER);
  assert.equal(can(owner, PERMISSION.RESET_WORLD, ownerId), true);
});

test("base roles provide defaults but do not grant owner-only powers", () => {
  assert.equal(can(deputy, PERMISSION.MANAGE_PLAYERS, ownerId), true);
  assert.equal(can(deputy, PERMISSION.MANAGE_GLOBAL_SETTINGS, ownerId), false);
  assert.equal(can(deputy, PERMISSION.RESET_WORLD, ownerId), false);
  assert.equal(can(deputy, PERMISSION.ASSIGN_TEAM_ROLES, ownerId), false);
  assert.equal(can(admin, PERMISSION.MANAGE_PLAYERS, ownerId), true);
  assert.equal(can(moderator, PERMISSION.MODERATE_CHAT, ownerId), true);
  assert.equal(can(player, PERMISSION.MODERATE_CHAT, ownerId), false);
});

test("owner can grant a delegable capability to a moderator", () => {
  const customModerator = { ...moderator, permissionOverrides: {
    grants: [PERMISSION.MANAGE_EVENTS], denies: [],
  }};
  assert.equal(can(customModerator, PERMISSION.MANAGE_EVENTS, ownerId), true);
  assert.equal(can(customModerator, PERMISSION.MANAGE_PLAYERS, ownerId), false);
});

test("owner can revoke a default capability from a team member", () => {
  const restrictedAdmin = { ...admin, permissionOverrides: {
    grants: [], denies: [PERMISSION.MANAGE_PLAYERS],
  }};
  assert.equal(can(restrictedAdmin, PERMISSION.MANAGE_PLAYERS, ownerId), false);
  assert.equal(can(restrictedAdmin, PERMISSION.MODERATE_CHAT, ownerId), true);
});

test("owner-only permissions cannot be delegated or overridden", () => {
  const forgedDeputy = { ...deputy, permissionOverrides: {
    grants: [PERMISSION.RESET_WORLD, PERMISSION.MANAGE_GLOBAL_SETTINGS, PERMISSION.ASSIGN_TEAM_ROLES],
    denies: [],
  }};
  assert.equal(can(forgedDeputy, PERMISSION.RESET_WORLD, ownerId), false);
  assert.equal(can(forgedDeputy, PERMISSION.MANAGE_GLOBAL_SETTINGS, ownerId), false);
  assert.equal(can(forgedDeputy, PERMISSION.ASSIGN_TEAM_ROLES, ownerId), false);
  assert.throws(() => assertPermissionOverrides(owner, moderator, {
    grants: [PERMISSION.RESET_WORLD], denies: [],
  }, ownerId), /nemožno/);
});

test("only owner can set member overrides", () => {
  const saved = assertPermissionOverrides(owner, moderator, {
    grants: [PERMISSION.MANAGE_EVENTS], denies: [PERMISSION.MANAGE_REPORTS],
  }, ownerId);
  assert.deepEqual(saved, {
    grants: [PERMISSION.MANAGE_EVENTS], denies: [PERMISSION.MANAGE_REPORTS],
  });
  assert.throws(() => assertPermissionOverrides(deputy, moderator, {
    grants: [], denies: [],
  }, ownerId), /oprávnenie/);
  assert.throws(() => assertPermissionOverrides(owner, owner, {
    grants: [], denies: [],
  }, ownerId), /majiteľa/);
});

test("unknown permissions are rejected", () => {
  assert.throws(() => assertPermissionOverrides(owner, moderator, {
    grants: ["world:delete_everything"], denies: [],
  }, ownerId));
  assert.ok(DELEGABLE_PERMISSIONS.includes(PERMISSION.MANAGE_ECONOMY));
});

test("role assignment and reset remain owner-only", () => {
  assert.equal(assertRoleAssignment(owner, player, ROLE.MODERATOR, ownerId), true);
  assert.throws(() => assertRoleAssignment(deputy, player, ROLE.MODERATOR, ownerId), /oprávnenie/);
  assert.throws(() => assertRoleAssignment(owner, player, ROLE.OWNER, ownerId), /majiteľa/);
  assert.equal(assertWorldReset(owner, ownerId), true);
  assert.throws(() => assertWorldReset(deputy, ownerId), /oprávnenie/);
});
