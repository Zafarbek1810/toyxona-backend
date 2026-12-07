# To'yxona Backend API

Node.js (Express) + Prisma + PostgreSQL. Saytdagi to'yxona, mutaxassis va bron modeli.

## Ishga tushirish

```bash
cd backend
npm install
npm run db:setup
npm run dev
```

API: `http://localhost:5050/api`

`db:setup` eski marketplace jadvallarini almashtiradi. Mavjud marketplace ma'lumotlari o'chadi.

## Demo hisoblar

Parol hammasi uchun: `Password123!`

| Rol | Telefon |
|-----|---------|
| Admin | `901111111` |
| To'yxona egasi | `933456789` |
| Mutaxassis | `944444444` |
| Mijoz | `901234567` |

## Asosiy endpointlar

Aloqa: `+998 97 360 87 87`

- `GET /api/home` — to'yxonalar, mutaxassislar, statistika
- `GET /api/venues` — katalog (`q`, `region`, `date`, `guests`, `amenities`)
- `GET /api/venues/:id` va `GET /api/venues/:id/availability?date=`
- `GET /api/specialists` va `GET /api/categories`
- `POST /api/bookings` — bron
- `POST /api/auth/register` — `customer`, `seller` (to'yxona egasi), `specialist`
- `GET|POST /api/owner/venues` — egasi kabineti
- `GET /api/owner/bookings` · `PATCH /api/owner/bookings/:id/status`
- `GET|PATCH /api/specialist/profile`
- `GET /api/admin/overview` · venues · specialists · bookings · reviews · settings
