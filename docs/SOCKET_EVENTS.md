# BiteGo Real-Time Socket.IO Protocol Specification

The BiteGo Central Backend uses Socket.IO (with Redis Adapter readiness for horizontal clustering) for bidirectional real-time communication across all four clients.

---

## 1. Authentication Handshake

Sockets authenticate using the JWT access token passed via query parameter, header, or auth object:

```javascript
// Client connection example
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', {
  path: '/socket.io',
  auth: {
    token: 'BEARER_JWT_ACCESS_TOKEN'
  }
});
```

---

## 2. Standard Room Topology

| Room Name | Accessible By | Purpose |
|:---|:---|:---|
| `user:{userId}` | Authenticated User | Personal updates, in-app notifications |
| `restaurant:{restaurantId}` | Restaurant Owner / Kitchen Staff | Live kitchen orders, cancellations, driver arrivals |
| `delivery:{deliveryPartnerId}` | Assigned Delivery Partner | Delivery dispatch offers, reassignments |
| `order:{orderId}` | Customer + Assigned Partner + Restaurant | Real-time order status, live GPS coordinates, ETA |
| `admin:operations` | Platform Administrators | Global operations feed, delayed orders, active dispatches |

---

## 3. Real-Time Events Catalog

### `order:created`
- **Sender:** Backend Order Engine
- **Target Room:** `restaurant:{restaurantId}`
- **Payload:**
```json
{
  "orderId": "ord_sample_active_1",
  "orderNumber": "BG-26-10492",
  "items": [
    { "name": "Hyderabadi Chicken Dum Biryani", "quantity": 2, "price": 289 }
  ],
  "pricing": { "total": 622, "itemsSubtotal": 578 },
  "createdAt": "2026-10-02T08:30:00Z"
}
```

### `order:statusChanged`
- **Sender:** Backend Order State Machine
- **Target Room:** `order:{orderId}`
- **Payload:**
```json
{
  "orderId": "ord_sample_active_1",
  "status": "PREPARING",
  "updatedAt": "2026-10-02T08:32:00Z"
}
```

### `delivery:offer`
- **Sender:** Backend Delivery Dispatch Service
- **Target Room:** `delivery:{deliveryPartnerId}`
- **Payload:**
```json
{
  "assignmentId": "asgn_98412",
  "orderId": "ord_sample_active_1",
  "orderNumber": "BG-26-10492",
  "restaurantName": "Spice Garden",
  "customerAddress": "14th Cross, Koramangala, Bengaluru",
  "distanceKm": 2.4,
  "earningsEstimate": 64,
  "expiresAt": "2026-10-02T08:31:00Z"
}
```

### `delivery:location`
- **Sender:** Delivery Partner App (forwarded by backend)
- **Target Room:** `order:{orderId}`
- **Payload:**
```json
{
  "deliveryPartnerId": "dp_rajesh",
  "orderId": "ord_sample_active_1",
  "location": [77.6225, 12.9348],
  "heading": 85,
  "speed": 22.4
}
```

### `notification:new`
- **Sender:** Backend Notification Service
- **Target Room:** `user:{userId}`
- **Payload:**
```json
{
  "id": "notif_8812",
  "title": "Food is on the way!",
  "message": "Rajesh Kumar has picked up your order and is heading towards your location.",
  "type": "ORDER_UPDATE",
  "createdAt": "2026-10-02T08:42:00Z"
}
```
