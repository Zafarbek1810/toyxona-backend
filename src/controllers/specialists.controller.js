import { z } from "zod";
import { prisma } from "../config/db.js";
import { ApiError, asyncHandler, created, ok, paginate, paginationMeta } from "../utils/helpers.js";
import { serializeCategory, serializeReview, serializeSpecialist } from "../utils/serializers.js";

const include = { category: true };

export const listCategories = asyncHandler(async (_req, res) => {
  const rows = await prisma.specialistCategory.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { specialists: { where: { status: "active" } } } } },
  });
  return ok(res, rows.map(serializeCategory));
});

export const adminCategories = asyncHandler(async (_req, res) => {
  const rows = await prisma.specialistCategory.findMany({
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { specialists: true } } },
  });
  return ok(res, rows.map(serializeCategory));
});

export const updateCategory = asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().min(1).optional(),
    short: z.string().min(1).optional(),
    icon: z.string().optional(),
    active: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  });
  const data = schema.parse(req.body);
  const row = await prisma.specialistCategory.update({
    where: { id: req.params.id },
    data,
    include: { _count: { select: { specialists: true } } },
  });
  return ok(res, serializeCategory(row));
});

const categorySchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "ID faqat kichik harf, raqam va tirelardan iborat bo'lsin"),
  name: z.string().min(1),
  short: z.string().min(1),
  icon: z.string().min(1),
  group: z.string().optional().nullable(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export const createCategory = asyncHandler(async (req, res) => {
  const input = categorySchema.parse(req.body);
  const last = await prisma.specialistCategory.aggregate({ _max: { sortOrder: true } });
  const row = await prisma.specialistCategory.create({
    data: { ...input, active: input.active ?? true, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    include: { _count: { select: { specialists: true } } },
  });
  return created(res, serializeCategory(row));
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  const used = await prisma.specialist.count({ where: { categoryId: id } });
  if (used > 0) throw new ApiError(409, "Bu kategoriyada mutaxassislar bor. Avval ularni boshqa kategoriyaga o'tkazing.");
  await prisma.specialistCategory.delete({ where: { id } });
  return ok(res, { message: "Kategoriya o'chirildi" });
});

export const listSpecialists = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate({ ...req.query, limit: req.query.limit || 100 });
  const where = { status: "active" };
  if (req.query.category) where.categoryId = String(req.query.category);
  if (req.query.region) where.region = String(req.query.region);
  if (req.query.featured === "1") where.featured = true;
  if (req.query.q) {
    const q = String(req.query.q);
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { region: { contains: q, mode: "insensitive" } },
      { bio: { contains: q, mode: "insensitive" } },
    ];
  }
  const [total, rows] = await Promise.all([
    prisma.specialist.count({ where }),
    prisma.specialist.findMany({ where, include, orderBy: [{ featured: "desc" }, { rating: "desc" }], skip, take: limit }),
  ]);
  return ok(res, rows.map(serializeSpecialist), paginationMeta(total, page, limit));
});

export const getSpecialist = asyncHandler(async (req, res) => {
  const item = await prisma.specialist.findUnique({
    where: { id: Number(req.params.id) },
    include,
  });
  if (!item) throw new ApiError(404, "Mutaxassis topilmadi");
  const isOwner = req.user?.specialist?.id === item.id || req.user?.role === "admin";
  if (item.status !== "active" && !isOwner) throw new ApiError(404, "Mutaxassis topilmadi");
  return ok(res, serializeSpecialist(item));
});

export const listSpecialistReviews = asyncHandler(async (req, res) => {
  const specialistId = Number(req.params.id);
  const reviews = await prisma.review.findMany({
    where: { specialistId, target: "specialist" },
    orderBy: { createdAt: "desc" },
    include: { specialist: true },
  });
  return ok(res, reviews.map(serializeReview));
});

export const adminListSpecialists = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.status) where.status = String(req.query.status);
  if (req.query.category) where.categoryId = String(req.query.category);
  if (req.query.q) {
    const q = String(req.query.q);
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
      { region: { contains: q, mode: "insensitive" } },
    ];
  }
  const rows = await prisma.specialist.findMany({ where, include, orderBy: { createdAt: "desc" } });
  return ok(res, rows.map(serializeSpecialist));
});

const specialistSchema = z.object({
  name: z.string().min(1),
  categoryId: z.string().min(1),
  region: z.string().min(1),
  district: z.string().optional(),
  phone: z.string().min(5),
  priceFrom: z.number().int().nullable().optional(),
  bio: z.string().optional(),
  image: z.string().optional().nullable(),
  featured: z.boolean().optional(),
  status: z.enum(["pending", "active", "inactive", "blocked"]).optional(),
});

export const adminCreateSpecialist = asyncHandler(async (req, res) => {
  const input = specialistSchema.parse(req.body);
  const item = await prisma.specialist.create({
    data: {
      ...input,
      district: input.district || "",
      bio: input.bio || "",
      priceFrom: input.priceFrom ?? null,
      status: input.status || "active",
    },
    include,
  });
  return created(res, serializeSpecialist(item));
});

export const updateSpecialist = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const current = await prisma.specialist.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Mutaxassis topilmadi");
  const isSelf = req.user.role === "specialist" && req.user.specialist?.id === id;
  const isAdmin = req.user.role === "admin";
  if (!isSelf && !isAdmin) throw new ApiError(403, "Ruxsat yo'q");

  const input = specialistSchema.partial().parse(req.body);
  if (!isAdmin) {
    delete input.featured;
    delete input.status;
  }
  const item = await prisma.specialist.update({ where: { id }, data: input, include });
  return ok(res, serializeSpecialist(item));
});

export const deleteSpecialist = asyncHandler(async (req, res) => {
  await prisma.specialist.delete({ where: { id: Number(req.params.id) } });
  return ok(res, { message: "Mutaxassis o'chirildi" });
});

export const mySpecialist = asyncHandler(async (req, res) => {
  const item = await prisma.specialist.findUnique({
    where: { id: req.user.specialist.id },
    include,
  });
  return ok(res, serializeSpecialist(item));
});

export const updateMySpecialist = asyncHandler(async (req, res) => {
  const input = specialistSchema.partial().parse(req.body);
  delete input.featured;
  delete input.status;
  const item = await prisma.specialist.update({
    where: { id: req.user.specialist.id },
    data: input,
    include,
  });
  return ok(res, serializeSpecialist(item));
});

export async function refreshSpecialistRating(specialistId) {
  const stats = await prisma.review.aggregate({
    where: { specialistId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  await prisma.specialist.update({
    where: { id: specialistId },
    data: {
      rating: Number(stats._avg.rating || 0),
      reviewCount: stats._count.rating,
    },
  });
}
