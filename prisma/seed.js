import bcrypt from "bcryptjs";
import { readFileSync } from "fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const catalog = JSON.parse(readFileSync(new URL("./catalog-data.json", import.meta.url), "utf8"));

const categories = [
  { id: "host", name: "Boshlovchi", short: "Boshlovchilar", icon: "🎤", sortOrder: 1 },
  { id: "photo", name: "Fotograf", short: "Foto va Video", icon: "📷", sortOrder: 2 },
  { id: "video", name: "Videograf", short: "Foto va Video", icon: "🎬", sortOrder: 3 },
  { id: "liveband", name: "Jonli ijro", short: "Sozandalar", icon: "🎻", sortOrder: 4 },
  { id: "cortege", name: "Kortej", short: "Avto Ijara", icon: "🚗", sortOrder: 5 },
  { id: "artist", name: "Artist", short: "Artist", icon: "🎵", sortOrder: 6 },
  { id: "dj", name: "DJ", short: "DJ", icon: "🎧", sortOrder: 7 },
  { id: "animator", name: "Animator", short: "Animator", icon: "🎈", sortOrder: 8 },
  { id: "decor", name: "Dekor", short: "Dekor", icon: "🎀", sortOrder: 9 },
  { id: "florist", name: "Florist", short: "Florist", icon: "🌸", sortOrder: 10 },
  { id: "catering", name: "Katering", short: "Katering", icon: "🍽️", sortOrder: 11 },
  { id: "makeup", name: "Vizajist", short: "Vizajist", icon: "💄", sortOrder: 12 },
  { id: "ensemble", name: "Ansambl", short: "Ansambl", icon: "🥁", sortOrder: 13 },
  { id: "karnay", name: "Karnay-surnay", short: "Karnay-surnay", icon: "🎺", sortOrder: 14 },
  { id: "drone", name: "Dron", short: "Dron", icon: "🚁", sortOrder: 15 },
  { id: "fire", name: "Olov shou", short: "Olov shou", icon: "🔥", sortOrder: 16 },
  { id: "cake", name: "Tortchi", short: "Tortchilar", icon: "🎂", sortOrder: 17 },
  { id: "bar", name: "Bar", short: "Bar", icon: "🥂", sortOrder: 18 },
  { id: "rental-snacks", name: "Ijaraga: Chaq chuq", short: "Ijaraga: Chaq chuq", icon: "🥜", group: "rental", sortOrder: 19 },
  { id: "rental-water", name: "Ijaraga: Ichimliklar", short: "Ijaraga: Ichimliklar", icon: "💧", group: "rental", sortOrder: 20 },
  { id: "rental-fruit", name: "Ijaraga: Mevalar", short: "Ijaraga: Mevalar", icon: "🍎", group: "rental", sortOrder: 21 },
  { id: "rental-dress", name: "Ijaraga: Kelin liboslar", short: "Ijaraga: Kelin liboslar", icon: "👰", group: "rental", sortOrder: 22 },
  { id: "rental-suit", name: "Ijaraga: Kuyov kastyumlar", short: "Ijaraga: Kuyov kastyumlar", icon: "🤵", group: "rental", sortOrder: 23 },
  { id: "rental-dishes", name: "Ijaraga: Idishlar", short: "Ijaraga: Idishlar", icon: "🍽️", group: "rental", sortOrder: 24 },
  { id: "rental-furniture", name: "Ijaraga: Stol stullar", short: "Ijaraga: Stol stullar", icon: "🪑", group: "rental", sortOrder: 25 },
  { id: "gift-baskets", name: "Sovg'a savatchalari", short: "Sovg'a savatchalari", icon: "🎁", sortOrder: 26 },
  { id: "trucks", name: "Yuk mashinalari", short: "Yuk mashinalari", icon: "🚚", sortOrder: 27 },
  { id: "bottle-collection", name: "Shisha idishlarni qabul qilish", short: "Shisha idishlarni qabul qilish", icon: "♻️", sortOrder: 28 },
  { id: "salad", name: "Salatchi", short: "Salatchi", icon: "🥗", sortOrder: 29 },
];

async function main() {
  console.log("Seed boshlandi...");
  const passwordHash = await bcrypt.hash("Password123!", 10);

  await prisma.platformSettings.upsert({
    where: { id: 1 },
    update: { phone: "+998 97 360 87 87" },
    create: {
      id: 1,
      name: "To'yxona",
      supportEmail: "info@toyxona.uz",
      phone: "+998 97 360 87 87",
      address: "Xorazm",
    },
  });

  for (const category of categories) {
    await prisma.specialistCategory.upsert({
      where: { id: category.id },
      update: category,
      create: category,
    });
  }

  const admin = await prisma.user.upsert({
    where: { phone: "901111111" },
    update: { passwordHash, role: "admin", active: true },
    create: {
      phone: "901111111",
      email: "admin@toyxona.uz",
      passwordHash,
      firstName: "Admin",
      lastName: "To'yxona",
      role: "admin",
      city: "Xorazm",
    },
  });

  await prisma.user.upsert({
    where: { phone: "901234567" },
    update: { passwordHash, role: "customer", active: true },
    create: {
      phone: "901234567",
      email: "jasur@example.com",
      passwordHash,
      firstName: "Jasur",
      lastName: "Karimov",
      role: "customer",
      city: "Xorazm",
    },
  });

  const ownerUser = await prisma.user.upsert({
    where: { phone: "933456789" },
    update: { passwordHash, role: "seller", active: true },
    create: {
      phone: "933456789",
      email: "afsona@toyxona.uz",
      passwordHash,
      firstName: "Dilshod",
      lastName: "Rahimov",
      role: "seller",
      city: "Xorazm",
    },
  });

  const owner = await prisma.ownerProfile.upsert({
    where: { userId: ownerUser.id },
    update: {},
    create: {
      userId: ownerUser.id,
      name: "Afsona to'yxonalari",
      phone: "933456789",
      email: "afsona@toyxona.uz",
      region: "Xorazm",
      description: "Xorazmdagi to'yxonalar egasi",
      verified: true,
      status: "active",
    },
  });

  const specialistUser = await prisma.user.upsert({
    where: { phone: "944444444" },
    update: { passwordHash, role: "specialist", active: true },
    create: {
      phone: "944444444",
      email: "rano@toyxona.uz",
      passwordHash,
      firstName: "Ra'no",
      lastName: "Sharipova",
      role: "specialist",
      city: "Xorazm",
    },
  });

  const venueCount = await prisma.venue.count();
  if (venueCount === 0) {
    for (const venue of catalog.venues) {
      await prisma.venue.create({
        data: {
          ownerId: venue === catalog.venues[0] ? owner.id : null,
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
          image: venue.image,
          gallery: JSON.stringify(venue.gallery || []),
          amenities: JSON.stringify(venue.amenities || []),
          menu: JSON.stringify(venue.menu || []),
          rating: venue.rating,
          reviewCount: venue.reviewCount,
          status: "active",
          halls: {
            create: (venue.halls || []).map((hall) => ({
              name: hall.name,
              capacity: hall.capacity,
              price: hall.price,
            })),
          },
        },
      });
    }
  }

  const specialistCount = await prisma.specialist.count();
  if (specialistCount === 0) {
    for (const item of catalog.specialists) {
      const linked = item.name === "Ra'no Sharipova";
      await prisma.specialist.create({
        data: {
          userId: linked ? specialistUser.id : null,
          categoryId: item.categoryId,
          name: item.name,
          region: item.region,
          phone: item.phone,
          priceFrom: item.priceFrom,
          bio: item.bio,
          image: item.image,
          rating: item.rating,
          reviewCount: item.reviewCount,
          featured: Boolean(item.featured),
          status: "active",
        },
      });
    }
  }

  const afsona = await prisma.venue.findFirst({ where: { name: "Afsona" } });
  if (afsona) {
    const existing = await prisma.booking.count();
    if (existing === 0) {
      const customer = await prisma.user.findUnique({ where: { phone: "901234567" } });
      await prisma.booking.create({
        data: {
          venueId: afsona.id,
          customerId: customer?.id,
          session: "evening",
          date: "2026-11-12",
          guests: 250,
          name: "Jasur Karimov",
          phone: "901234567",
          note: "Kechki to'y",
          status: "pending",
        },
      });
    }
  }

  console.log("Tayyor.");
  console.log("Admin:", admin.phone, "parol: Password123!");
  console.log("To'yxona egasi: 933456789");
  console.log("Mutaxassis: 944444444");
  console.log("Mijoz: 901234567");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
