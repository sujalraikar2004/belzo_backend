# BiteGo Order State Machine Specification

The BiteGo Central Backend serves as the **SINGLE SOURCE OF TRUTH** for the entire food ordering and delivery lifecycle. Neither the Customer Mobile App, Restaurant Partner Web App, Delivery Partner App, nor Admin Dashboard may arbitrarily dictate order status transitions without strict server-side state machine verification.

---

## 1. Complete Lifecycle Graph

```
          [CREATED]
             │
             ▼
     [PAYMENT_PENDING]
             │
             ▼
    [PAYMENT_CONFIRMED] ──────────────────────────┐
             │                                    │
             ▼                                    ▼
    [RESTAURANT_ACCEPTED]                 [RESTAURANT_REJECTED] (Refund eligible)
             │
             ▼
        [PREPARING]
             │
             ▼
    [READY_FOR_PICKUP]
             │
             ▼ (Dispatches to eligible Delivery Partners)
 [DELIVERY_PARTNER_ASSIGNED]
             │
             ▼
    [PARTNER_ACCEPTED]
             │
             ▼
[PARTNER_REACHED_RESTAURANT]
             │
             ▼
     [ORDER_PICKED_UP]
             │
             ▼
    [OUT_FOR_DELIVERY] (Live GPS coordinates streaming)
             │
             ▼ (Customer 6-Digit OTP verification required)
        [DELIVERED]
             │
             ▼
        [COMPLETED] ──> Triggers Settlement calculation
```

---

## 2. Failure & Terminal States

| Failure State | Triggered By | Refund Implication | Notes |
|:---|:---|:---|:---|
| `PAYMENT_FAILED` | Gateway Webhook / Customer | No payment captured | Order abandoned |
| `RESTAURANT_REJECTED` | Restaurant Partner / Admin | Full 100% Refund | Auto-notifies customer |
| `CUSTOMER_CANCELLED` | Customer (Prior to PREPARING) | Full Refund | Locked once kitchen starts cooking |
| `RESTAURANT_CANCELLED` | Restaurant / Kitchen | Full Refund | Kitchen emergency / ingredient stockout |
| `DELIVERY_CANCELLED` | Delivery Partner / Admin | Re-dispatch attempt | If partner vehicle breakdown, re-offers to next nearest partner |
| `ORDER_FAILED` | Admin Operations | Operational review | Address unreachable or customer no-show |
| `REFUNDED` | Admin Finance / Super Admin | Reversal via Razorpay | Creates immutable Audit Log record |

---

## 3. Transition Matrix & Role Authorization

| From State | Allowed Target State | Authorized Actor Roles | Reason Required? |
|:---|:---|:---|:---|
| `CREATED` | `PAYMENT_PENDING` | `CUSTOMER`, `ADMIN` | No |
| `PAYMENT_PENDING` | `PAYMENT_CONFIRMED` | Gateway Webhook, `ADMIN`, `CUSTOMER` | No |
| `PAYMENT_PENDING` | `PAYMENT_FAILED` | Gateway Webhook, `ADMIN` | Yes |
| `PAYMENT_CONFIRMED` | `RESTAURANT_ACCEPTED` | `RESTAURANT_OWNER`, `RESTAURANT_STAFF`, `ADMIN` | No |
| `PAYMENT_CONFIRMED` | `RESTAURANT_REJECTED` | `RESTAURANT_OWNER`, `RESTAURANT_STAFF`, `ADMIN` | Yes |
| `PAYMENT_CONFIRMED` | `CUSTOMER_CANCELLED` | `CUSTOMER`, `ADMIN` | Yes |
| `RESTAURANT_ACCEPTED`| `PREPARING` | `RESTAURANT_OWNER`, `RESTAURANT_STAFF`, `ADMIN` | No |
| `PREPARING` | `READY_FOR_PICKUP` | `RESTAURANT_OWNER`, `RESTAURANT_STAFF`, `ADMIN` | No |
| `READY_FOR_PICKUP` | `DELIVERY_PARTNER_ASSIGNED` | Backend Dispatch Engine, `ADMIN` | No |
| `DELIVERY_PARTNER_ASSIGNED` | `PARTNER_ACCEPTED` | `DELIVERY_PARTNER`, `ADMIN` | No |
| `PARTNER_ACCEPTED` | `PARTNER_REACHED_RESTAURANT` | `DELIVERY_PARTNER`, `ADMIN` | No |
| `PARTNER_REACHED_RESTAURANT` | `ORDER_PICKED_UP` | `DELIVERY_PARTNER`, `ADMIN` | No |
| `ORDER_PICKED_UP` | `OUT_FOR_DELIVERY` | `DELIVERY_PARTNER`, `ADMIN` | No |
| `OUT_FOR_DELIVERY` | `DELIVERED` | `DELIVERY_PARTNER` (with Valid OTP), `ADMIN` | No |
| `DELIVERED` | `COMPLETED` | System / `ADMIN` | No |
| `COMPLETED` | `REFUNDED` | `ADMIN` (Finance Admin, Super Admin) | Yes |

---

## 4. Delivery Verification Security

- **6-Digit Secure OTP**: Generated cryptographically by backend on order placement.
- **Custody Handshake**: Only the customer knows their delivery OTP.
- **Brute Force Protection**: Maximum 3 verification attempts. After 3 failed OTP submissions, order completion is locked and escalated to Admin Operations.
