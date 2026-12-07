import { assignedVenueId, assertSingleAssignment } from "../utils/ownerVenue.js";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  AMENITY_IDS,
  ApiError,
  asyncHandler,
  created,
  isIsoDate,
  isValidUzPhone,
  normalizePhone,
  ok,
  paginate,
  paginationMeta,
  SESSIONS,
  toJson,
} from "../utils/helpers.js";
import { serializeBooking, serializeReview, serializeVenue } from "../utils/serializers.js";

const venueInclude = {
  halls: true,
  owner: true,
  _count: { select: { bookings: true } },
};

const hallSchema = z.object({
  name: z.string().min(1),
  capacity: z.number().int().nonnegative(),
  price: z.number().int().nullable().optional(),
});

const venueSchema = z.object({
  name: z.string().min(1),
  region: z.string().min(1),
  district: z.string().min(1),
  address: z.string().min(1),
  phone: z.string().min(5),
  hours: z.string().optional(),
  description: z.string().min(1),
  minGuests: z.number().int().nonnegative().optional(),
  maxGuests: z.number().int().nonnegative().optional(),
  priceFrom: z.number().int().nullable().optional(),
  image: z.string().optional().nullable(),
  gallery: z.array(z.string()).optional(),
  amenities: z.array(z.string()).optional(),
  menu: z.array(z.string()).optional(),
  halls: z.array(hallSchema).optional(),
  status: z.enum(["pending", "active", "inactive", "blocked"]).optional(),
  ownerId: z.number().int().nullable().optional(),
});

function venueData(input, { isAdmin }) {
  const amenities = (input.amenities || []).filter((id) => AMENITY_IDS.includes(id));
  const data = {
    name: input.name,
    region: input.region,
    district: input.district,
    address: input.address,
    phone: input.phone,
    hours: input.hours || "09:00 - 23:00",
    description: input.description,
    minGuests: input.minGuests ?? 0,
    maxGuests: input.maxGuests ?? 0,
    priceFrom: input.priceFrom ?? null,
    image: input.image || input.gallery?.[0] || null,
    gallery: toJson(input.gallery || []),
    amenities: toJson(amenities),
    menu: toJson((input.menu || []).map((item) => item.trim()).filter(Boolean)),
  };
  if (input.status) data.status = input.status;
  if (isAdmin && input.ownerId !== undefined) data.ownerId = input.ownerId;
  return data;
}

async function replaceHalls(tx, venueId, halls = []) {
  await tx.hall.deleteMany({ where: { venueId } });
  if (!halls.length) return;
  await tx.hall.createMany({
    data: halls.map((hall) => ({
      venueId,
      name: hall.name,
      capacity: hall.capacity,
      price: hall.price ?? null,
    })),
  });
}

function publicWhere(req) {
  const where = { status: "active" };
  if (req.query.q) {
    const q = String(req.query.q);
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { district: { contains: q, mode: "insensitive" } },
      { region: { contains: q, mode: "insensitive" } },
    ];
  }
  if (req.query.region) where.region = String(req.query.region);
  if (req.query.district) where.district = String(req.query.district);
  const guests = Number(req.query.guests);
  if (guests > 0) where.maxGuests = { gte: guests };
  return where;
}

export const listVenues = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate({ ...req.query, limit: req.query.limit || 100 });
  const where = publicWhere(req);
  const [total, rows] = await Promise.all([
    prisma.venue.count({ where }),
    prisma.venue.findMany({ where, include: venueInclude, orderBy: { name: "asc" }, skip, take: limit }),
  ]);

  let data = rows.map(serializeVenue);
  if (req.query.date && isIsoDate(req.query.date)) {
    const booked = await prisma.booking.findMany({
      where: {
        date: String(req.query.date),
        status: { not: "cancelled" },
        venueId: { in: rows.map((row) => row.id) },
      },
      select: { venueId: true },
    });
    const full = new Set();
    const counts = {};
    booked.forEach((item) => {
      counts[item.venueId] = (counts[item.venueId] || 0) + 1;
      if (counts[item.venueId] >= SESSIONS.length) full.add(item.venueId);
    });
    data = data.filter((venue) => !full.has(venue.id));
  }
  if (req.query.amenities) {
    const wanted = String(req.query.amenities).split(",").filter(Boolean);
    data = data.filter((venue) => wanted.every((id) => venue.amenities.includes(id)));
  }

  return ok(res, data, paginationMeta(total, page, limit));
});

export const getVenue = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const venue = await prisma.venue.findUnique({ where: { id }, include: venueInclude });
  if (!venue) throw new ApiError(404, "To'yxona topilmadi");
  if (venue.status !== "active" && req.user?.role !== "admin" && req.user?.owner?.id !== venue.ownerId) {
    throw new ApiError(404, "To'yxona topilmadi");
  }
  return ok(res, serializeVenue(venue));
});

export const venueSlots = asyncHandler(async (req, res) => {
  const venueId = Number(req.params.id);
  const today = new Date().toISOString().slice(0, 10);
  const rows = await prisma.booking.findMany({
    where: { venueId, status: { not: "cancelled" }, date: { gte: today } },
    select: { date: true, session: true },
  });
  return ok(res, rows);
});

export const publicSlots = asyncHandler(async (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const rows = await prisma.booking.findMany({
    where: { status: { not: "cancelled" }, date: { gte: today } },
    select: { venueId: true, date: true, session: true },
  });
  return ok(res, rows);
});

export const venueAvailability = asyncHandler(async (req, res) => {
  const venueId = Number(req.params.id);
  const date = String(req.query.date || "");
  if (!isIsoDate(date)) throw new ApiError(400, "Sana YYYY-MM-DD formatida bo'lishi kerak");
  const bookings = await prisma.booking.findMany({
    where: { venueId, date, status: { not: "cancelled" } },
    select: { session: true },
  });
  const taken = bookings.map((item) => item.session);
  return ok(res, {
    date,
    taken,
    free: SESSIONS.filter((session) => !taken.includes(session)),
  });
});

export const listVenueReviews = asyncHandler(async (req, res) => {
  const venueId = Number(req.params.id);
  const reviews = await prisma.review.findMany({
    where: { venueId, target: "venue" },
    orderBy: { createdAt: "desc" },
    include: { venue: true },
  });
  return ok(res, reviews.map(serializeReview));
});

async function assertOwnerVenue(req, id) {
  const venue = await prisma.venue.findUnique({ where: { id } });
  if (!venue) throw new ApiError(404, "To'yxona topilmadi");
  if (req.user.role !== "admin" && venue.id !== await assignedVenueId(req.user)) {
    throw new ApiError(403, "Bu to'yxonani tahrirlash huquqi yo'q");
  }
  return venue;
}

export const ownerListVenues = asyncHandler(async (req, res) => {
  const where = req.user.role === "admin" ? {} : { id: await assignedVenueId(req.user) };
  const rows = await prisma.venue.findMany({ where, include: venueInclude, orderBy: { createdAt: "desc" } });
  return ok(res, rows.map(serializeVenue));
});

export const createVenue = asyncHandler(async (req, res) => {
  if (req.user.role !== "admin") throw new ApiError(403, "To'yxonani faqat administrator qo'shadi");
  const input = venueSchema.extend({ ownerPassword: z.string().optional() }).parse(req.body);
  const data = venueData(input, { isAdmin: true });
  if (!data.status) data.status = "active";

  let credentials;
  if (input.ownerPassword !== undefined) {
    if (input.ownerId != null) throw new ApiError(400, "Mavjud egani biriktiring yoki yangi hisob yarating");
    const phone = normalizePhone(input.phone);
    if (!isValidUzPhone(phone)) throw new ApiError(400, "Login uchun O'zbekiston telefon raqamini kiriting");
    if (input.ownerPassword.trim().length < 8 || bcrypt.truncates(input.ownerPassword)) {
      throw new ApiError(400, "Parol kamida 8 belgidan iborat va 72 baytdan oshmasligi kerak");
    }
    if (await prisma.user.findUnique({ where: { phone }, select: { id: true } })) {
      throw new ApiError(409, "Bu telefon raqam boshqa hisobda ishlatilmoqda");
    }
    credentials = { phone, passwordHash: await bcrypt.hash(input.ownerPassword, 10) };
  }

  const venue = await prisma.$transaction(async (tx) => {
    if (credentials) {
      const profile = await tx.ownerProfile.create({
        data: {
          name: input.name,
          phone: credentials.phone,
          region: input.region,
          status: "active",
          user: {
            create: { ...credentials, firstName: input.name, lastName: "Egasi", role: "seller", city: input.region },
          },
        },
        select: { id: true },
      });
      data.ownerId = profile.id;
    } else {
      await assertSingleAssignment(tx, data.ownerId);
    }
    const createdVenue = await tx.venue.create({ data });
    await replaceHalls(tx, createdVenue.id, input.halls || []);
    return tx.venue.findUnique({ where: { id: createdVenue.id }, include: venueInclude });
  });
  return created(res, serializeVenue(venue));
});

export const updateVenue = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  await assertOwnerVenue(req, id);
  const input = venueSchema.partial().parse(req.body);
  const isAdmin = req.user.role === "admin";
  const data = {};
  const fields = ["name", "region", "district", "address", "phone", "hours", "description", "minGuests", "maxGuests"];
  fields.forEach((key) => {
    if (input[key] !== undefined) data[key] = input[key];
  });
  if (input.priceFrom !== undefined) data.priceFrom = input.priceFrom;
  if (input.image !== undefined) data.image = input.image;
  if (input.gallery) {
    data.gallery = toJson(input.gallery);
    if (!input.image) data.image = input.gallery[0] || null;
  }
  if (input.amenities) data.amenities = toJson(input.amenities.filter((item) => AMENITY_IDS.includes(item)));
  if (input.menu) data.menu = toJson(input.menu);
  if (input.status && (isAdmin || input.status === "inactive" || input.status === "pending")) data.status = input.status;
  if (isAdmin && input.ownerId !== undefined) data.ownerId = input.ownerId;

  const venue = await prisma.$transaction(async (tx) => {
    if (data.ownerId !== undefined) await assertSingleAssignment(tx, data.ownerId, id);
    await tx.venue.update({ where: { id }, data });
    if (input.halls) await replaceHalls(tx, id, input.halls);
    return tx.venue.findUnique({ where: { id }, include: venueInclude });
  });
  return ok(res, serializeVenue(venue));
});

export const deleteVenue = asyncHandler(async (req, res) => {
  if (req.user.role !== "admin") throw new ApiError(403, "To'yxonani faqat administrator o'chiradi");
  const id = Number(req.params.id);
  await assertOwnerVenue(req, id);
  await prisma.venue.delete({ where: { id } });
  return ok(res, { message: "To'yxona o'chirildi" });
});

export const adminListVenues = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.status) where.status = String(req.query.status);
  if (req.query.q) {
    const q = String(req.query.q);
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { region: { contains: q, mode: "insensitive" } },
      { district: { contains: q, mode: "insensitive" } },
    ];
  }
  const rows = await prisma.venue.findMany({ where, include: venueInclude, orderBy: { createdAt: "desc" } });
  return ok(res, rows.map(serializeVenue));
});

export const setVenueStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = z.enum(["pending", "active", "inactive", "blocked"]).parse(req.body.status);
  const venue = await prisma.venue.update({ where: { id }, data: { status }, include: venueInclude });
  return ok(res, serializeVenue(venue));
});

const bookingSchema = z.object({
  venueId: z.number().int(),
  session: z.enum(["morning", "lunch", "evening"]),
  date: z.string(),
  guests: z.number().int().positive(),
  name: z.string().min(1),
  phone: z.string().min(5),
  note: z.string().optional(),
});

export const createBooking = asyncHandler(async (req, res) => {
  const input = bookingSchema.parse(req.body);
  if (!isIsoDate(input.date)) throw new ApiError(400, "Sana noto'g'ri");
  const venue = await prisma.venue.findUnique({ where: { id: input.venueId } });
  if (!venue || venue.status !== "active") throw new ApiError(404, "To'yxona topilmadi");
  if (venue.maxGuests && input.guests > venue.maxGuests) {
    throw new ApiError(400, `Mehmonlar soni ${venue.maxGuests} dan oshmasligi kerak`);
  }

  const clash = await prisma.booking.findFirst({
    where: {
      venueId: input.venueId,
      date: input.date,
      session: input.session,
      status: { not: "cancelled" },
    },
  });
  if (clash) throw new ApiError(409, "Bu sana va seans allaqachon band");

  const booking = await prisma.booking.create({
    data: {
      venueId: input.venueId,
      customerId: req.user?.role === "customer" ? req.user.id : null,
      session: input.session,
      date: input.date,
      guests: input.guests,
      name: input.name,
      phone: input.phone,
      note: input.note || "",
    },
    include: { venue: true },
  });

  if (venue.ownerId) {
    const owner = await prisma.ownerProfile.findUnique({ where: { id: venue.ownerId } });
    if (owner) {
      await prisma.notification.create({
        data: {
          userId: owner.userId,
          title: "Yangi bron",
          message: `${venue.name}: ${input.date} kuni yangi so'rov`,
          type: "booking",
        },
      });
    }
  }

  return created(res, serializeBooking(booking));
});

export const myBookings = asyncHandler(async (req, res) => {
  const phone = String(req.user.phone || "");
  const rows = await prisma.booking.findMany({
    include: { venue: true },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const mine = rows.filter((item) => {
    if (item.customerId === req.user.id) return true;
    const digits = String(item.phone || "").replace(/\D/g, "");
    const tail = digits.startsWith("998") ? digits.slice(3) : digits;
    return tail.endsWith(phone) || phone.endsWith(tail);
  });
  return ok(res, mine.map(serializeBooking));
});

export const ownerBookings = asyncHandler(async (req, res) => {
  const where = {};
  if (req.user.role !== "admin") {
    where.venueId = await assignedVenueId(req.user);
  }
  if (req.query.status) where.status = String(req.query.status);
  const rows = await prisma.booking.findMany({
    where,
    include: { venue: true },
    orderBy: { createdAt: "desc" },
  });
  return ok(res, rows.map(serializeBooking));
});

export const updateBookingStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = z.enum(["pending", "confirmed", "cancelled"]).parse(req.body.status);
  const booking = await prisma.booking.findUnique({ where: { id }, include: { venue: true } });
  if (!booking) throw new ApiError(404, "Bron topilmadi");
  const userPhone = String(req.user.phone || "");
  const bookingDigits = String(booking.phone || "").replace(/\D/g, "");
  const bookingTail = bookingDigits.startsWith("998") ? bookingDigits.slice(3) : bookingDigits;
  const phoneMatch = req.user.role === "customer" && bookingTail.length >= 9 && (bookingTail.endsWith(userPhone) || userPhone.endsWith(bookingTail));
  const isCustomer = (req.user.role === "customer" && booking.customerId === req.user.id) || phoneMatch;
  const isOwner = req.user.role === "seller" && booking.venueId === await assignedVenueId(req.user);
  const isAdmin = req.user.role === "admin";
  if (!isCustomer && !isOwner && !isAdmin) throw new ApiError(403, "Ruxsat yo'q");
  if (isCustomer && status !== "cancelled") throw new ApiError(403, "Mijoz faqat bekor qila oladi");

  const updated = await prisma.booking.update({
    where: { id },
    data: { status },
    include: { venue: true },
  });
  return ok(res, serializeBooking(updated));
});

export async function refreshVenueRating(venueId) {
  const stats = await prisma.review.aggregate({
    where: { venueId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  await prisma.venue.update({
    where: { id: venueId },
    data: {
      rating: Number(stats._avg.rating || 0),
      reviewCount: stats._count.rating,
    },
  });
}
