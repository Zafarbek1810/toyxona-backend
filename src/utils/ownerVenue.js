import { prisma } from "../config/db.js";
import { ApiError } from "./helpers.js";

// Older seed data may link several venues to one owner. Only the first
// assignment is manageable; other venues remain available to administrators.
export async function assignedVenueId(user) {
  if (!user.owner?.id) return -1;
  const venue = await prisma.venue.findFirst({
    where: { ownerId: user.owner.id },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  return venue?.id ?? -1;
}

export async function assertSingleAssignment(tx, ownerId, venueId) {
  if (ownerId == null) return;
  // Serialize assignments to this owner, including concurrent admin requests.
  await tx.$queryRaw`SELECT id FROM "OwnerProfile" WHERE id = ${ownerId} FOR UPDATE`;
  const other = await tx.venue.findFirst({
    where: { ownerId, ...(venueId ? { id: { not: venueId } } : {}) },
    select: { id: true },
  });
  if (other) throw new ApiError(409, "Bu egaga allaqachon to'yxona biriktirilgan");
}
