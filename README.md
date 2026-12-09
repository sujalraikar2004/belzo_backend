# 🍔 BiteGo Food Delivery Ecosystem - Central Backend

Welcome to the **BiteGo Central Backend**, the single source of truth for the entire BiteGo food delivery platform connecting four core client applications:
1. **BiteGo Customer Mobile App** (React Native / Expo)
2. **BiteGo Restaurant Partner Web App** (Kitchen Dashboard & Catalog)
3. **BiteGo Delivery Partner Mobile App** (Driver Telemetry & Dispatch)
4. **BiteGo Admin Web Application** (Operations, Finance, Settlements, & Audit)

---

## 🏗️ Architecture & Technology Stack

- **Runtime & Language:** Node.js 22 LTS, TypeScript 5.8
- **Web Framework:** Express.js 4.21 with strict security headers (Helmet), CORS, Compression & Cookie-Parser
- **Database:** MongoDB with Mongoose 8 (Geospatial `2dsphere` indexes, compound query optimization, resilient fallback repository)
- **Caching & Ephemeral State:** Redis (ioredis) with high-availability in-memory fallback
- **Real-Time Communication:** Socket.IO with authenticated room topologies (`user:{id}`, `restaurant:{id}`, `delivery:{id}`, `order:{id}`, `admin:operations`)
- **Payments & Webhooks:** Razorpay HMAC-SHA256 signature verification and idempotent webhook processing
- **Routing & Maps:** OpenStreetMap / OSRM engine with haversine fallback for ETA and distance calculations
- **Validation:** Zod schemas across body, query, and path parameters
- **Security & RBAC:** Multi-tier Role-Based Access Control (`CUSTOMER`, `RESTAURANT_OWNER`, `RESTAURANT_STAFF`, `DELIVERY_PARTNER`, `ADMIN`) with fine-grained capability checks

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- Node.js 18+ (Node 22 recommended)
- Optional: Local MongoDB & Redis (app operates with automatic resilient fallback if external databases are not running)

### 2. Installation
```bash
npm install
```

### 3. Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 4. Running the Backend
```bash
# Start development server with Vite API explorer on http://localhost:3000
npm run dev

# Run unit and integration tests
npm test

# Run database seeder
npm run seed

# Build production bundle
npm run build

# Start production server
npm start
```

---

## 🔑 Demo Seed Accounts (Password for all: `BiteGo@123`)

| Client Persona | Email | Role | Features Accessible |
|:---|:---|:---|:---|
| **Super Admin** | `admin@bitego.com` | `ADMIN (SUPER_ADMIN)` | Global Dashboard, Live Operations, Approvals, Refunds, Settlements, Audit Logs |
| **Ops Admin** | `ops@bitego.com` | `ADMIN (OPERATIONS_ADMIN)` | Order dispatch, delivery management, live map tracking |
| **Restaurant Partner** | `spicegarden@bitego.com` | `RESTAURANT_OWNER` | Kitchen order accept/reject, food prep, menu editing, operating hours |
| **Delivery Partner** | `rajesh.dp@bitego.com` | `DELIVERY_PARTNER` | Delivery offers, GPS updates, arrival confirmation, OTP verification |
| **Customer** | `customer@bitego.com` | `CUSTOMER` | Restaurant discovery, cart, checkout, live order tracking, reviews |

---

## 📡 Key Endpoints

- **Health:** `GET /health`
- **Readiness:** `GET /ready`
- **OpenAPI Docs:** `GET /api/v1/docs`
- **Auth:** `POST /api/v1/auth/login`, `POST /api/v1/auth/register`, `POST /api/v1/auth/refresh`
- **Customer:** `GET /api/v1/customers/restaurants`, `POST /api/v1/customers/orders`, `POST /api/v1/customers/orders/:id/review`
- **Restaurant:** `GET /api/v1/restaurant/orders`, `POST /api/v1/restaurant/orders/:id/accept`, `POST /api/v1/restaurant/orders/:id/ready`
- **Delivery:** `GET /api/v1/delivery/offers`, `POST /api/v1/delivery/offers/:id/accept`, `POST /api/v1/delivery/orders/:id/complete`
- **Admin:** `GET /api/v1/admin/dashboard`, `GET /api/v1/admin/live-operations`, `POST /api/v1/admin/restaurants/:id/approve`
- **Delivery region:** Admins with `delivery-regions.manage` can read and replace the active GeoJSON polygon with `GET /api/v1/admin/delivery-region` and `PUT /api/v1/admin/delivery-region`. Customers can check a `[longitude, latitude]` pair with `POST /api/v1/customers/delivery-region/check`.
- **Payments:** `POST /api/v1/payments/create-order`, `POST /api/v1/payments/verify`, `POST /api/v1/payments/webhook`

### Delivery region policy

The admin web app's **Delivery Region** screen lets an authorized administrator click a polygon fence on the OpenStreetMap map. The backend validates the GeoJSON ring and applies an inclusive point-in-polygon check during both pricing quotes and order creation, so a client cannot bypass the fence by skipping the UI. Boundary points are accepted. Until an administrator saves a fence, delivery is unavailable (fail-closed).

---

## 🧪 Testing Suite

Run the full suite of unit and integration tests:
```bash
npm test
```
Tests cover:
- State Machine Transition Rules & Role Authorization
- Pricing Engine & Tamper-proof subtotal recalculation
- Coupon Validation (minimum spend, per-user limits, caps)
- Delivery Dispatch & Customer 6-Digit OTP verification
- Razorpay Signature HMAC verification & Webhook Idempotency
- Granular RBAC Permissions
