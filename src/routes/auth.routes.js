import { Router } from "express";
import { unlink } from "node:fs/promises";
import * as auth from "../controllers/auth.controller.js";
import { registrationImages } from "../controllers/uploads.controller.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.post("/register", registrationImages, auth.register, (err, req, _res, next) => {
  Promise.allSettled((req.files || []).map((file) => unlink(file.path))).then(() => next(err));
});
router.post("/login", auth.login);
router.post("/forgot-password", auth.forgotPassword);
router.post("/reset-password", auth.resetPassword);
router.post("/logout", authenticate, auth.logout);
router.get("/me", authenticate, auth.me);

export default router;
