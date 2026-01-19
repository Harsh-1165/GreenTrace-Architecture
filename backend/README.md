# GreenTrace Backend (Express + MongoDB)

## Folder structure (current)
- `backend/server.js` - starts the server
- `backend/app.js` - express app + middleware + route mounting
- `backend/config/db.js` - MongoDB connection
- `auth.js` (repo root) - JWT auth module (access+refresh, email verify, reset)
- `users.js` (repo root) - user management routes
- `backend/routes/products.js` - marketplace routes (products, reviews, cart, orders)
- `backend/env.example` - environment template (copy to `.env`)

## 1) Install dependencies

From `backend/`:

```bash
npm install
```

## 2) Configure environment

This workspace blocks dotfiles in some setups. Do this locally:

- Copy `backend/env.example` to `backend/.env`
- Fill:
  - `MONGODB_URI`
  - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
  - `CLOUDINARY_*` (required for image uploads)
  - SMTP (optional in dev)

Generate JWT secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## 3) Run the server

```bash
npm run dev
```

Server will run on: `http://localhost:5000`

## API mounts
- Auth: `http://localhost:5000/api/v1/auth`
- Users: `http://localhost:5000/api/v1/users`
- Products: `http://localhost:5000/api/v1/products`
- Advisory: `http://localhost:5000/api/v1/advisory`

## Quick test flow (Postman / Thunder Client)

1) Register:
- `POST /api/v1/auth/register`

2) Verify email:
- `POST /api/v1/auth/verify-email` with `{ "token": "..." }`
  - In dev, the token link is printed in the API response under `dev.verifyUrl`.

3) Login:
- `POST /api/v1/auth/login` -> returns `accessToken` + sets refresh cookie

4) Use access token:
- `Authorization: Bearer <accessToken>`

