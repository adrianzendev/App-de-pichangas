import { test } from "node:test";
import assert from "node:assert/strict";
import { insertMatchSchema, insertRuleSchema, insertVenueSchema } from "../shared/schema";
import { MATCH_COVERS_MAX, MATCH_DESCRIPTION_MAX, RULE_LIMITS, VENUE_LIMITS } from "../shared/limits";

const match = { venueId: "v1", title: "Pichanga", startsAt: new Date(Date.now() + 86_400_000), format: "futbol_7", level: "recreativo", gender: "mixto", maxPlayers: 14, pricePerPlayer: 10 };
const venue = { name: "Cancha Uno", district: "Wanchaq", surface: "loza" };

test("partido: descripcion y portadas hasta el tope compartido", () => {
  assert.equal(insertMatchSchema.safeParse({ ...match, description: "a".repeat(MATCH_DESCRIPTION_MAX) }).success, true);
  assert.equal(insertMatchSchema.safeParse({ ...match, description: "a".repeat(MATCH_DESCRIPTION_MAX + 1) }).success, false);
  assert.equal(insertMatchSchema.safeParse({ ...match, photos: Array(MATCH_COVERS_MAX + 1).fill("/objects/x") }).success, false);
});

test("cancha y regla: largos maximos tambien en el servidor", () => {
  assert.equal(insertVenueSchema.safeParse(venue).success, true);
  assert.equal(insertVenueSchema.safeParse({ ...venue, address: "a".repeat(VENUE_LIMITS.address.max + 1) }).success, false);
  assert.equal(insertRuleSchema.safeParse({ title: "Puntualidad", description: "a".repeat(RULE_LIMITS.description.max + 1), icon: "clock" }).success, false);
});
