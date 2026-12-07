import { parseJson, BOOKING_STATUS_UZ, LISTING_STATUS_UZ } from "./helpers.js";

export function serializeUser(user) {
  if (!user) return null;
  const base = {
    id: user.id,
    phone: user.phone,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`.trim(),
    role: user.role,
    birthDate: user.birthDate,
    city: user.city,
    active: user.active,
    language: user.language,
    currency: user.currency,
    settings: {
      bookingUpdates: user.bookingUpdates,
      promoEmails: user.promoEmails,
      smsAlerts: user.smsAlerts,
      language: user.language,
      currency: user.currency,
    },
    createdAt: user.createdAt,
  };
  if (user.owner) base.owner = serializeOwner(user.owner);
  if (user.specialist) base.specialist = serializeSpecialist(user.specialist);
  if (user._count?.bookings != null) base.bookingsCount = user._count.bookings;
  return base;
}

export function serializeOwner(owner) {
  if (!owner) return null;
  return {
    id: owner.id,
    userId: owner.userId,
    name: owner.name,
    phone: owner.phone,
    email: owner.email,
    region: owner.region,
    description: owner.description,
    verified: owner.verified,
    status: owner.status,
    statusLabel: LISTING_STATUS_UZ[owner.status] || owner.status,
    venueCount: owner._count?.venues ?? owner.venueCount,
    createdAt: owner.createdAt,
    ...(owner.user ? { user: serializeUser(owner.user) } : {}),
  };
}

export function serializeHall(hall) {
  return {
    id: String(hall.id),
    name: hall.name,
    capacity: hall.capacity,
    price: hall.price,
  };
}

export function serializeVenue(venue) {
  if (!venue) return null;
  const gallery = parseJson(venue.gallery, []);
  const amenities = parseJson(venue.amenities, []);
  const menu = parseJson(venue.menu, []);
  return {
    id: venue.id,
    ownerId: venue.ownerId,
    name: venue.name,
    region: venue.region,
    district: venue.district,
    address: venue.address,
    phone: venue.phone,
    hours: venue.hours,
    description: venue.description,
    minGuests: venue.minGuests,
    maxGuests: venue.maxGuests,
    priceFrom: venue.priceFrom,
    image: venue.image || gallery[0] || null,
    gallery,
    amenities,
    halls: (venue.halls || []).map(serializeHall),
    menu,
    rating: venue.rating,
    reviewCount: venue.reviewCount,
    status: venue.status,
    statusLabel: LISTING_STATUS_UZ[venue.status] || venue.status,
    bookingCount: venue._count?.bookings,
    owner: venue.owner ? serializeOwner(venue.owner) : undefined,
    createdAt: venue.createdAt,
  };
}

export function serializeSpecialist(item) {
  if (!item) return null;
  return {
    id: item.id,
    userId: item.userId,
    name: item.name,
    categoryId: item.categoryId,
    category: item.category?.name,
    categoryIcon: item.category?.icon,
    region: item.region,
    district: item.district,
    phone: item.phone,
    priceFrom: item.priceFrom,
    rating: item.rating,
    reviewCount: item.reviewCount,
    image: item.image,
    gallery: parseJson(item.gallery, []),
    bio: item.bio,
    featured: item.featured,
    status: item.status,
    statusLabel: LISTING_STATUS_UZ[item.status] || item.status,
    createdAt: item.createdAt,
  };
}

export function serializeCategory(category) {
  if (!category) return null;
  return {
    id: category.id,
    name: category.name,
    short: category.short,
    icon: category.icon,
    group: category.group,
    active: category.active,
    sortOrder: category.sortOrder,
    count: category._count?.specialists,
  };
}

export function serializeBooking(booking) {
  if (!booking) return null;
  return {
    id: booking.id,
    venueId: booking.venueId,
    venueName: booking.venue?.name,
    image: booking.venue?.image,
    region: booking.venue?.region,
    session: booking.session,
    date: booking.date,
    guests: booking.guests,
    name: booking.name,
    phone: booking.phone,
    note: booking.note,
    status: booking.status,
    statusLabel: BOOKING_STATUS_UZ[booking.status] || booking.status,
    customerId: booking.customerId,
    createdAt: booking.createdAt,
  };
}

export function serializeReview(review) {
  if (!review) return null;
  return {
    id: review.id,
    target: review.target,
    targetId: review.venueId || review.specialistId,
    venueId: review.venueId,
    specialistId: review.specialistId,
    venueName: review.venue?.name,
    specialistName: review.specialist?.name,
    name: review.name,
    rating: review.rating,
    text: review.text,
    reply: review.reply,
    repliedAt: review.repliedAt,
    createdAt: review.createdAt,
  };
}

export function serializeFavorite(fav) {
  return {
    id: fav.id,
    kind: fav.kind,
    venue: fav.venue ? serializeVenue(fav.venue) : null,
    specialist: fav.specialist ? serializeSpecialist(fav.specialist) : null,
  };
}
