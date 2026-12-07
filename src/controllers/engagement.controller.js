import { assignedVenueId } from "../utils/ownerVenue.js";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { ApiError, asyncHandler, created, ok } from "../utils/helpers.js";
import { serializeFavorite, serializeReview } from "../utils/serializers.js";
import { refreshVenueRating } from "./venues.controller.js";
import { refreshSpecialistRating } from "./specialists.controller.js";

const reviewSchema = z.object({
  target: z.enum(["venue", "specialist"]),
  targetId: z.number().int(),
  rating: z.number().int().min(1).max(5),
  text: z.string().min(2),
  name: z.string().optional(),
});

export const createReview = asyncHandler(async (req, res) => {
  const input = reviewSchema.parse(req.body);
  const name = input.name?.trim() || (req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : "");
  if (!name) throw new ApiError(400, "Ismni kiriting");
  const data = {
    target: input.target,
    userId: req.user?.id ?? null,
    name,
    rating: input.rating,
    text: input.text,
  };

  if (input.target === "venue") {
    const venue = await prisma.venue.findUnique({ where: { id: input.targetId } });
    if (!venue) throw new ApiError(404, "To'yxona topilmadi");
    data.venueId = venue.id;
  } else {
    const specialist = await prisma.specialist.findUnique({ where: { id: input.targetId } });
    if (!specialist) throw new ApiError(404, "Mutaxassis topilmadi");
    data.specialistId = specialist.id;
  }

  const review = await prisma.review.create({
    data,
    include: { venue: true, specialist: true },
  });
  if (review.venueId) await refreshVenueRating(review.venueId);
  if (review.specialistId) await refreshSpecialistRating(review.specialistId);
  return created(res, serializeReview(review));
});

export const listReviews = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.target) where.target = String(req.query.target);
  const rows = await prisma.review.findMany({
    where,
    include: { venue: true, specialist: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return ok(res, rows.map(serializeReview));
});

export const ownerReviews = asyncHandler(async (req, res) => {
  const rows = await prisma.review.findMany({
    where: { venueId: await assignedVenueId(req.user) },
    include: { venue: true, specialist: true },
    orderBy: { createdAt: "desc" },
  });
  return ok(res, rows.map(serializeReview));
});

export const specialistReviews = asyncHandler(async (req, res) => {
  const rows = await prisma.review.findMany({
    where: { specialistId: req.user.specialist.id },
    include: { venue: true, specialist: true },
    orderBy: { createdAt: "desc" },
  });
  return ok(res, rows.map(serializeReview));
});

export const replyReview = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const reply = z.string().min(1).parse(req.body.reply);
  const review = await prisma.review.findUnique({
    where: { id },
    include: { venue: true, specialist: true },
  });
  if (!review) throw new ApiError(404, "Sharh topilmadi");

  const ownsVenue = req.user.role === "seller" && review.venueId === await assignedVenueId(req.user);
  const ownsSpecialist = req.user.role === "specialist" && review.specialistId === req.user.specialist?.id;
  if (req.user.role !== "admin" && !ownsVenue && !ownsSpecialist) {
    throw new ApiError(403, "Ruxsat yo'q");
  }

  const updated = await prisma.review.update({
    where: { id },
    data: { reply, repliedAt: new Date() },
    include: { venue: true, specialist: true },
  });
  return ok(res, serializeReview(updated));
});

export const deleteReview = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const review = await prisma.review.delete({ where: { id } });
  if (review.venueId) await refreshVenueRating(review.venueId);
  if (review.specialistId) await refreshSpecialistRating(review.specialistId);
  return ok(res, { message: "Sharh o'chirildi" });
});

export const listFavorites = asyncHandler(async (req, res) => {
  const rows = await prisma.favorite.findMany({
    where: { userId: req.user.id },
    include: { venue: { include: { halls: true } }, specialist: { include: { category: true } } },
    orderBy: { createdAt: "desc" },
  });
  return ok(res, rows.map(serializeFavorite));
});

export const toggleFavorite = asyncHandler(async (req, res) => {
  const schema = z.object({
    kind: z.enum(["venue", "specialist"]),
    id: z.number().int(),
  });
  const input = schema.parse(req.body);
  const where =
    input.kind === "venue"
      ? { userId: req.user.id, venueId: input.id }
      : { userId: req.user.id, specialistId: input.id };
  const existing = await prisma.favorite.findFirst({ where });
  if (existing) {
    await prisma.favorite.delete({ where: { id: existing.id } });
    return ok(res, { favorited: false, kind: input.kind, id: input.id });
  }
  await prisma.favorite.create({
    data: {
      userId: req.user.id,
      kind: input.kind,
      venueId: input.kind === "venue" ? input.id : null,
      specialistId: input.kind === "specialist" ? input.id : null,
    },
  });
  return ok(res, { favorited: true, kind: input.kind, id: input.id });
});
