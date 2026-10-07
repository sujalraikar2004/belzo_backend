# BiteGo Database Schema & MongoDB Indexing Specification

The database is built on **MongoDB with Mongoose**. All schemas enforce strict validation, referential integrity, and performant 2dsphere and compound indexes.

---

## 1. Core Collections Overview

| Collection | Key Fields | Primary Indexes | Notes |
|:---|:---|:---|:---|
| `users` | `email`, `phone`, `passwordHash`, `role`, `adminRole` | `{ email: 1 }` (unique), `{ phone: 1 }` (unique), `{ role: 1 }` | Unified identity system for all 4 clients |
| `restaurants` | `name`, `slug`, `location`, `status`, `rating`, `commissionPercent` | `{ slug: 1 }` (unique), `{ location: '2dsphere' }`, `{ status: 1 }` | Stores GeoJSON Point coordinates for spatial queries |
| `menuItems` | `restaurantId`, `categoryId`, `name`, `price`, `isAvailable` | `{ restaurantId: 1, isAvailable: 1 }`, `{ categoryId: 1 }` | Dish modifiers, portion sizes & Veg flag |
| `categories` | `name`, `slug`, `image`, `status`, `sortOrder` | `{ slug: 1 }` (unique), `{ sortOrder: 1 }` | Global food categorization |
| `orders` | `orderNumber`, `customerId`, `restaurantId`, `deliveryPartnerId`, `status`, `pricing`, `deliveryOtp` | `{ orderNumber: 1 }` (unique), `{ customerId: 1, createdAt: -1 }`, `{ restaurantId: 1, status: 1 }` | Single source of truth with immutable item snapshots |
| `payments` | `orderId`, `customerId`, `amount`, `status`, `razorpayPaymentId` | `{ orderId: 1 }`, `{ razorpayPaymentId: 1 }` (sparse unique) | Razorpay transaction tracking & webhook logs |
| `deliveryPartners` | `userId`, `name`, `phone`, `currentLocation`, `onlineStatus`, `currentOrderId` | `{ currentLocation: '2dsphere' }`, `{ onlineStatus: 1 }`, `{ userId: 1 }` (unique) | Dynamic driver telemetry and availability |
| `deliveryAssignments` | `orderId`, `deliveryPartnerId`, `status`, `expiresAt` | `{ orderId: 1 }`, `{ deliveryPartnerId: 1, status: 1 }` | Atomic dispatch offers with expiration TTL |
| `coupons` | `code`, `type`, `value`, `minimumOrder`, `usedCount`, `usageLimit` | `{ code: 1 }` (unique), `{ isActive: 1 }` | Atomic concurrency increments |
| `reviews` | `orderId`, `restaurantId`, `customerId`, `rating`, `comment` | `{ orderId: 1 }` (unique), `{ restaurantId: 1 }` | Rating aggregation onto restaurant records |
| `supportTickets` | `ticketNumber`, `createdBy`, `userType`, `status`, `messages` | `{ ticketNumber: 1 }` (unique), `{ createdBy: 1 }`, `{ status: 1 }` | Customer and partner inquiry threads |
| `settlements` | `entityType`, `entityId`, `periodStart`, `grossSales`, `netPayout` | `{ entityId: 1, periodStart: 1 }` | Restaurant & driver periodic accounting |
| `auditLogs` | `actorId`, `actorRole`, `action`, `entity`, `entityId`, `timestamp` | `{ entity: 1, entityId: 1 }`, `{ timestamp: -1 }` | Immutable security audit trail |

---

## 2. Geospatial Representation

Restaurants and Delivery Partners use standard GeoJSON Points:

```json
{
  "location": {
    "type": "Point",
    "coordinates": [77.6208, 12.9344] // [Longitude, Latitude]
  }
}
```

Indexed with `2dsphere` to allow native `$nearSphere` and `$geoWithin` queries for radius-based restaurant discovery and driver dispatch.
