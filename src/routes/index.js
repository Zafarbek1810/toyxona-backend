import { Router } from "express";
import { authenticate, optionalAuth, requireOwner, requireRoles, requireSpecialist } from "../middleware/auth.js";
import authRoutes from "./auth.routes.js";
import usersRoutes from "./users.routes.js";
import * as venues from "../controllers/venues.controller.js";
import * as specialists from "../controllers/specialists.controller.js";
import * as engagement from "../controllers/engagement.controller.js";
import * as platform from "../controllers/platform.controller.js";
import { imageUpload, saveUpload } from "../controllers/uploads.controller.js";

const api = Router();

api.use("/auth", authRoutes);
api.use("/users", usersRoutes);

api.get("/health", (_req, res) => {
  res.json({
    success: true,
    message: "To'yxona API ishlayapti",
    time: new Date().toISOString(),
  });
});

api.get("/home", platform.home);
api.get("/regions", platform.getRegions);
api.get("/venues", venues.listVenues);
api.get("/slots", venues.publicSlots);
api.get("/venues/:id", optionalAuth, venues.getVenue);
api.get("/venues/:id/availability", venues.venueAvailability);
api.get("/venues/:id/slots", venues.venueSlots);
api.get("/venues/:id/reviews", venues.listVenueReviews);
api.get("/specialists", specialists.listSpecialists);
api.get("/specialists/:id", optionalAuth, specialists.getSpecialist);
api.get("/specialists/:id/reviews", specialists.listSpecialistReviews);
api.get("/categories", specialists.listCategories);
api.post("/uploads", authenticate, requireRoles("admin", "seller"), imageUpload, saveUpload);

const bookings = Router();
bookings.post("/", optionalAuth, venues.createBooking);
bookings.get("/mine", authenticate, venues.myBookings);
bookings.patch("/:id/status", authenticate, venues.updateBookingStatus);
api.use("/bookings", bookings);

const favorites = Router();
favorites.use(authenticate);
favorites.get("/", engagement.listFavorites);
favorites.post("/toggle", engagement.toggleFavorite);
api.use("/favorites", favorites);

const reviews = Router();
reviews.get("/", engagement.listReviews);
reviews.post("/", optionalAuth, engagement.createReview);
api.use("/reviews", reviews);

const notifications = Router();
notifications.use(authenticate);
notifications.get("/", platform.listNotifications);
notifications.patch("/:id/read", platform.markNotificationRead);
api.use("/notifications", notifications);

const owner = Router();
owner.use(authenticate, requireOwner);
owner.get("/overview", platform.ownerOverview);
owner.patch("/profile", platform.updateOwnerProfile);
owner.get("/venues", venues.ownerListVenues);
owner.post("/venues", venues.createVenue);
owner.patch("/venues/:id", venues.updateVenue);
owner.delete("/venues/:id", venues.deleteVenue);
owner.get("/bookings", venues.ownerBookings);
owner.patch("/bookings/:id/status", venues.updateBookingStatus);
owner.get("/reviews", engagement.ownerReviews);
owner.post("/reviews/:id/reply", engagement.replyReview);
api.use("/owner", owner);

const specialistPanel = Router();
specialistPanel.use(authenticate, requireSpecialist);
specialistPanel.get("/overview", platform.specialistOverview);
specialistPanel.get("/profile", specialists.mySpecialist);
specialistPanel.patch("/profile", specialists.updateMySpecialist);
specialistPanel.get("/reviews", engagement.specialistReviews);
specialistPanel.post("/reviews/:id/reply", engagement.replyReview);
api.use("/specialist", specialistPanel);

const admin = Router();
admin.use(authenticate, requireRoles("admin"));
admin.use("/users", usersRoutes);
admin.get("/overview", platform.adminOverview);
admin.get("/venues", venues.adminListVenues);
admin.post("/venues", venues.createVenue);
admin.patch("/venues/:id", venues.updateVenue);
admin.delete("/venues/:id", venues.deleteVenue);
admin.patch("/venues/:id/status", venues.setVenueStatus);
admin.get("/specialists", specialists.adminListSpecialists);
admin.post("/specialists", specialists.adminCreateSpecialist);
admin.patch("/specialists/:id", specialists.updateSpecialist);
admin.delete("/specialists/:id", specialists.deleteSpecialist);
admin.get("/categories", specialists.adminCategories);
admin.post("/categories", specialists.createCategory);
admin.patch("/categories/:id", specialists.updateCategory);
admin.delete("/categories/:id", specialists.deleteCategory);
admin.get("/bookings", venues.ownerBookings);
admin.patch("/bookings/:id/status", venues.updateBookingStatus);
admin.get("/reviews", engagement.listReviews);
admin.delete("/reviews/:id", engagement.deleteReview);
admin.get("/settings", platform.getSettings);
admin.patch("/settings", platform.updateSettings);
api.use("/admin", admin);

export default api;
