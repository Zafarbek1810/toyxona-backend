import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/config/db.js";
import { assignedVenueId, assertSingleAssignment } from "../src/utils/ownerVenue.js";
import { createVenue, deleteVenue, updateVenue, ownerBookings } from "../src/controllers/venues.controller.js";

function call(handler, req) {
  return new Promise((resolve, reject) => handler(req, {
    status() { return this; },
    json: resolve,
  }, reject));
}

test("seller assignment and API boundaries", async (t) => {
  const user = { role: "seller", owner: { id: 7 } };
  const original = { findFirst: prisma.venue.findFirst, findUnique: prisma.venue.findUnique, bookings: prisma.booking.findMany };
  t.after(() => { prisma.venue.findFirst = original.findFirst; prisma.venue.findUnique = original.findUnique; prisma.booking.findMany = original.bookings; });
  prisma.venue.findFirst = async ({ where, orderBy }) => {
    assert.equal(where.ownerId, 7);
    assert.deepEqual(orderBy, { id: "asc" });
    return { id: 10 };
  };
  prisma.venue.findUnique = async () => ({ id: 11, ownerId: 7 });
  prisma.booking.findMany = async ({ where }) => {
    assert.equal(where.venueId, 10);
    assert.equal(where.status, "pending");
    return [];
  };
  assert.equal(await assignedVenueId({}), -1);
  assert.equal(await assignedVenueId(user), 10);
  await assert.rejects(call(createVenue, { user, body: {} }), { statusCode: 403 });
  await assert.rejects(call(deleteVenue, { user, params: { id: "10" } }), { statusCode: 403 });
  // Even a legacy second venue with the same owner cannot be edited.
  await assert.rejects(call(updateVenue, { user, params: { id: "11" }, body: {} }), { statusCode: 403 });
  await call(ownerBookings, { user, query: { status: "pending" } });
});

test("admin assignment locks owner and rejects a second venue", async () => {
  const steps = [];
  const tx = {
    $queryRaw: async () => { steps.push("lock"); },
    venue: { findFirst: async ({ where }) => {
      steps.push("check");
      assert.deepEqual(where, { ownerId: 7, id: { not: 10 } });
      return { id: 11 };
    } },
  };
  await assert.rejects(assertSingleAssignment(tx, 7, 10), { statusCode: 409 });
  assert.deepEqual(steps, ["lock", "check"]);
  await assertSingleAssignment(tx, null, 10);
});
