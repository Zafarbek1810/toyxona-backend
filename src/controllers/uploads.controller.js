import fs from "fs";
import path from "path";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { ApiError, asyncHandler, ok } from "../utils/helpers.js";

const dir = path.resolve(process.cwd(), env.uploadDir);
fs.mkdirSync(dir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, dir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

const imageExtensions = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);

function imageFilter(_req, file, cb) {
  if (!imageExtensions.has(file.mimetype)) {
    return cb(new ApiError(400, "Faqat JPG, PNG, WEBP yoki GIF rasm yuklash mumkin"));
  }
  cb(null, true);
}

const maxImageSize = 5 * 1024 * 1024;

export const imageUpload = multer({
  storage,
  limits: { fileSize: maxImageSize },
  fileFilter: imageFilter,
}).single("file");

export const registrationImages = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (_req, file, cb) => cb(null, randomUUID() + imageExtensions.get(file.mimetype)),
  }),
  limits: { fileSize: maxImageSize, files: 10, fields: 12 },
  fileFilter: imageFilter,
}).array("images", 10);

export const saveUpload = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Rasm tanlanmadi");
  return ok(res, { url: `/uploads/${req.file.filename}` });
});
