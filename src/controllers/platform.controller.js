import { assignedVenueId } from "../utils/ownerVenue.js";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { asyncHandler, ok, REGIONS } from "../utils/helpers.js";
import { serializeSpecialist, serializeVenue } from "../utils/serializers.js";

export const home = asyncHandler(async (_req, res) => {
  const [venues, specialists, venueCount, specialistCount, bookingCount] = await Promise.all([
    prisma.venue.findMany({
      where: { status: "active" },
      include: { halls: true },
      orderBy: { rating: "desc" },
      take: 8,
    }),
    prisma.specialist.findMany({
      where: { status: "active", featured: true },
      include: { category: true },
      take: 8,
    }),
    prisma.venue.count({ where: { status: "active" } }),
    prisma.specialist.count({ where: { status: "active" } }),
    prisma.booking.count({ where: { status: { not: "cancelled" } } }),
  ]);

  return ok(res, {
    venues: venues.map(serializeVenue),
    specialists: specialists.map(serializeSpecialist),
    regions: REGIONS,
    stats: { venues: venueCount, specialists: specialistCount, bookings: bookingCount },
  });
});

export const getRegions = asyncHandler(async (_req, res) => {
  return ok(res, REGIONS);
});

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export const adminOverview = asyncHandler(async (_req, res) => {
  const [venues, specialists, bookings, users, pendingVenues, pendingSpecialists, pendingBookings] =
    await Promise.all([
      prisma.venue.count(),
      prisma.specialist.count(),
      prisma.booking.count(),
      prisma.user.count({ where: { role: "customer" } }),
      prisma.venue.count({ where: { status: "pending" } }),
      prisma.specialist.count({ where: { status: "pending" } }),
      prisma.booking.count({ where: { status: "pending" } }),
    ]);

  const since = new Date();
  since.setMonth(since.getMonth() - 5);
  since.setDate(1);
  const recent = await prisma.booking.findMany({
    where: { createdAt: { gte: since } },
    select: { createdAt: true, status: true },
  });
  const buckets = {};
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    buckets[monthKey(d)] = { month: monthKey(d), bookings: 0, confirmed: 0 };
  }
  recent.forEach((item) => {
    const key = monthKey(item.createdAt);
    if (!buckets[key]) return;
    buckets[key].bookings += 1;
    if (item.status === "confirmed") buckets[key].confirmed += 1;
  });

  return ok(res, {
    kpis: { venues, specialists, bookings, users, pendingVenues, pendingSpecialists, pendingBookings },
    series: Object.values(buckets),
  });
});

export const updateOwnerProfile = asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().min(1).optional(),
    phone: z.string().optional(),
    email: z.string().email().optional().nullable(),
    region: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
  });
  const data = schema.parse(req.body);
  const owner = await prisma.ownerProfile.update({
    where: { id: req.user.owner.id },
    data,
  });
  return ok(res, owner);
});

export const ownerOverview = asyncHandler(async (req, res) => {
  const venueId = await assignedVenueId(req.user);
  const [venues, bookings, pending, reviews] = await Promise.all([
    prisma.venue.count({ where: { id: venueId } }),
    prisma.booking.count({ where: { venueId, status: { not: "cancelled" } } }),
    prisma.booking.count({ where: { venueId, status: "pending" } }),
    prisma.review.count({ where: { venueId } }),
  ]);
  const upcoming = await prisma.booking.findMany({
    where: { venueId, status: { not: "cancelled" }, date: { gte: new Date().toISOString().slice(0, 10) } },
    include: { venue: true },
    orderBy: { date: "asc" },
    take: 6,
  });
  return ok(res, {
    kpis: { venues, bookings, pending, reviews },
    upcoming: upcoming.map((item) => ({
      id: item.id,
      venueName: item.venue.name,
      date: item.date,
      session: item.session,
      guests: item.guests,
      name: item.name,
      status: item.status,
    })),
  });
});

export const specialistOverview = asyncHandler(async (req, res) => {
  const specialist = req.user.specialist;
  const reviews = await prisma.review.count({ where: { specialistId: specialist.id } });
  return ok(res, {
    profile: {
      name: specialist.name,
      status: specialist.status,
      rating: specialist.rating,
      reviewCount: specialist.reviewCount,
      featured: specialist.featured,
    },
    reviews,
  });
});

export const getSettings = asyncHandler(async (_req, res) => {
  const settings = await prisma.platformSettings.findUnique({ where: { id: 1 } });
  return ok(res, settings);
});

export const updateSettings = asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().min(1).optional(),
    supportEmail: z.string().email().optional(),
    phone: z.string().min(5).optional(),
    address: z.string().optional(),
    autoApproveVenues: z.boolean().optional(),
    autoApproveSpecialists: z.boolean().optional(),
    maintenanceMode: z.boolean().optional(),
  });
  const data = schema.parse(req.body);
  const settings = await prisma.platformSettings.upsert({
    where: { id: 1 },
    update: data,
    create: { id: 1, ...data },
  });
  return ok(res, settings);
});

export const listNotifications = asyncHandler(async (req, res) => {
  const items = await prisma.notification.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const unread = items.filter((item) => !item.read).length;
  return ok(res, { items, unread });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({
    where: { id: Number(req.params.id), userId: req.user.id },
    data: { read: true },
  });
  return ok(res, { message: "O'qildi" });
});
