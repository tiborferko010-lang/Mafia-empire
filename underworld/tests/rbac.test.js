import test from "node:test";
import assert from "node:assert/strict";
import {
  ROLE, PERMISSION, resolveRole, can, assertRoleAssignment, assertWorldReset,
} from "../src/rbac.js";

const ownerId = "account-owner";
const owner = { id: ownerId, role: ROLE.PLAYER };
const deputy = { id: "account-deputy", role: ROLE.DEPUTY_OWNER };
const admin = { id: "account-admin", role: ROLE.ADMIN };
const moderator = { id: "account-mod", role: ROLE.MODERATOR };
const player = { id: "account-player", role: ROLE.PLAYER };

test("owner identity comes from server configuration, not mutable account role", () => {
  assert.equal(resolveRole(owner, ownerId), ROLE.OWNER);
  assert.equal(can(owner, PERMISSION.RESET_WORLD, ownerId), true);
});

test("deputy has operational powers but cannot change global settings or reset", () => {
  assert.equal(can(deputy, PERMISSION.MANAGE_PLAYERS, ownerId), true);
  assert.equal(can(deputy, PERMISSION.MANAGE_GLOBAL_SETTINGS, ownerId), false);
  assert.equal(can(deputy, PERMISSION.RESET_WORLD, ownerId), false);
  assert.equal(can(deputy, PERMISSION.ASSIGN_TEAM_ROLES, ownerId), false);
});

test("admin and moderator have progressively limited permissions", () => {
  assert.equal(can(admin, PERMISSION.MANAGE_PLAYERS, ownerId), true);
  assert.equal(can(admin, PERMISSION.MANAGE_GLOBAL_SETTINGS, ownerId), false);
  assert.equal(can(moderator, PERMISSION.MODERATE_CHAT, ownerId), true);
  assert.equal(can(moderator, PERMISSION.MANAGE_PLAYERS, ownerId), false);
  assert.equal(can(player, PERMISSION.MODERATE_CHAT, ownerId), false);
});

test("only owner can assign team roles and cannot assign another owner", () => {
  assert.equal(assertRoleAssignment(owner, player, ROLE.MODERATOR, ownerId), true);
  assert.throws(() => assertRoleAssignment(deputy, player, ROLE.MODERATOR, ownerId), /oprávnenie/);
  assert.throws(() => assertRoleAssignment(owner, player, ROLE.OWNER, ownerId), /majiteľa/);
  assert.throws(() => assertRoleAssignment(owner, owner, ROLE.PLAYER, ownerId), /majiteľa/);
});

test("only owner can reset world", () => {
  assert.equal(assertWorldReset(owner, ownerId), true);
  assert.throws(() => assertWorldReset(deputy, ownerId), /oprávnenie/);
  assert.throws(() => assertWorldReset(admin, ownerId), /oprávnenie/);
});
