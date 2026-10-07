# BiteGo Backend API Contract Specification

All endpoints are versioned under `/api/v1/*`. Responses conform to standard JSON envelopes:

### Standard Success Response:
```json
{
  "success": true,
  "message": "Optional descriptive status message",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  }
}
```

### Standard Error Response:
```json
{
  "success": false,
  "message": "Invalid credentials or unauthorized",
  "code": "UNAUTHORIZED",
  "requestId": "4fa815e9-1234-4b56-8cde-876543210abc",
  "errors": []
}
```

---

## 1. Authentication (`/api/v1/auth`)

| Endpoint | Method | Role | Description |
|:---|:---|:---|:---|
| `/register` | `POST` | Public | Register Customer, Restaurant, Delivery Partner |
| `/login` | `POST` | Public | Authenticate with email and password |
| `/refresh` | `POST` | Public | Rotate refresh token and issue new access token |
| `/logout` | `POST` | Authenticated | Revoke refresh token and clear cookie |
| `/me` | `GET` | Authenticated | Get current authenticated user profile & permissions |

---

## 2. Customer APIs (`/api/v1/customers`)

| Endpoint | Method | Role | Description |
|:---|:---|:---|:---|
| `/restaurants` | `GET` | Public / Optional Auth | Search restaurants by name, cuisine, city, location |
| `/restaurants/:id` | `GET` | Public | Get restaurant details and operating hours |
| `/restaurants/:id/menu` | `GET` | Public | Get categorized menu items, options, and modifiers |
| `/calculate-pricing` | `POST` | `CUSTOMER` | Server recalculation of subtotal, tax, delivery fee & coupon |
| `/orders` | `POST` | `CUSTOMER` | Place an order atomically with idempotency support |
| `/orders` | `GET` | `CUSTOMER` | Fetch customer order history (paginated) |
| `/orders/:id` | `GET` | `CUSTOMER` | Get detailed order timeline and live partner location |
| `/orders/:id/cancel` | `POST` | `CUSTOMER` | Cancel order prior to food preparation |
| `/orders/:id/review` | `POST` | `CUSTOMER` | Submit review and rating for completed order |

---

## 3. Restaurant Partner APIs (`/api/v1/restaurant`)

| Endpoint | Method | Role | Description |
|:---|:---|:---|:---|
| `/dashboard` | `GET` | `RESTAURANT_OWNER` | Kitchen overview: pending orders, today's revenue, ratings |
| `/orders` | `GET` | `RESTAURANT_OWNER` | Real-time incoming order queue filtered by status |
| `/orders/:id/accept` | `POST` | `RESTAURANT_OWNER` | Accept incoming order |
| `/orders/:id/reject` | `POST` | `RESTAURANT_OWNER` | Reject order with reason (triggers refund) |
| `/orders/:id/preparing` | `POST` | `RESTAURANT_OWNER` | Mark food cooking underway |
| `/orders/:id/ready` | `POST` | `RESTAURANT_OWNER` | Mark order packed & ready (triggers driver dispatch) |
| `/menu` | `GET` | `RESTAURANT_OWNER` | View all restaurant dishes |
| `/menu` | `POST` | `RESTAURANT_OWNER` | Add dish with modifiers and photos |
| `/menu/:id` | `PATCH` | `RESTAURANT_OWNER` | Edit price, availability or descriptions |
| `/availability` | `POST` | `RESTAURANT_OWNER` | Pause / resume accepting online orders |

---

## 4. Delivery Partner APIs (`/api/v1/delivery`)

| Endpoint | Method | Role | Description |
|:---|:---|:---|:---|
| `/status` | `POST` | `DELIVERY_PARTNER` | Toggle `ONLINE` / `OFFLINE` status |
| `/offers` | `GET` | `DELIVERY_PARTNER` | List pending delivery assignment offers |
| `/offers/:id/accept` | `POST` | `DELIVERY_PARTNER` | Accept delivery offer atomically |
| `/offers/:id/decline` | `POST` | `DELIVERY_PARTNER` | Decline offer (re-dispatches to next candidate) |
| `/active` | `GET` | `DELIVERY_PARTNER` | View current order in transit |
| `/location` | `POST` | `DELIVERY_PARTNER` | Send live GPS coordinates (latitude, longitude, speed) |
| `/orders/:id/reached-restaurant` | `POST` | `DELIVERY_PARTNER` | Confirm arrival at restaurant |
| `/orders/:id/picked-up` | `POST` | `DELIVERY_PARTNER` | Confirm food pickup and transition out for delivery |
| `/orders/:id/complete` | `POST` | `DELIVERY_PARTNER` | Validate customer 6-digit OTP and complete delivery |
| `/earnings` | `GET` | `DELIVERY_PARTNER` | View total earnings, balance, and completed orders |

---

## 5. Payments Gateway (`/api/v1/payments`)

| Endpoint | Method | Role | Description |
|:---|:---|:---|:---|
| `/create-order` | `POST` | `CUSTOMER` | Create Razorpay payment order for BiteGo order |
| `/verify` | `POST` | `CUSTOMER` | Verify Razorpay HMAC SHA256 payment signature |
| `/webhook` | `POST` | Razorpay Webhook | Idempotent signature-verified webhook handler |

---

## 6. Admin Web Application (`/api/v1/admin`)

| Endpoint | Method | Permission | Description |
|:---|:---|:---|:---|
| `/dashboard` | `GET` | `dashboard.view` | GMV, AOV, cancellations, top restaurants |
| `/live-operations` | `GET` | `dashboard.view` | Live operations map feed: active orders, delayed orders |
| `/restaurants` | `GET` | `restaurants.view` | Restaurant onboarding list |
| `/restaurants/:id/approve` | `POST` | `restaurants.approve` | Approve restaurant partner onboarding |
| `/restaurants/:id/reject` | `POST` | `restaurants.reject` | Reject application with audit log |
| `/restaurants/:id/suspend` | `POST` | `restaurants.suspend` | Suspend restaurant account |
| `/orders` | `GET` | `orders.view` | Filter all ecosystem orders |
| `/orders/:id/cancel` | `POST` | `orders.cancel` | Operational order cancellation |
| `/orders/:id/refund` | `POST` | `refunds.process` | Issue Razorpay refund with reason |
| `/delivery-partners` | `GET` | `delivery.view` | List delivery fleet |
| `/customers` | `GET` | `customers.view` | List registered customers |
| `/users/:id/suspend` | `POST` | `customers.suspend` | Freeze user account |
| `/settlements` | `GET` | `settlements.view` | Financial payout ledger |
| `/settlements/:id/pay` | `POST` | `settlements.process` | Mark settlement disbursed |
| `/coupons` | `POST` | `catalog.create` | Create promotional voucher |
| `/audit-logs` | `GET` | `audit.view` | View immutable administrative audit trail |
