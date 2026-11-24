# Reservation Inspection — Portal Walkthrough

Purpose: find out if the compute **reservation** that's now charging you ₹15,427/mo (up from ₹10,330 in Aug) is over-provisioned, and if any of it is "waste" we can cancel or exchange for a refund.

## Reservation Metadata (already extracted)

| Field | Value |
|---|---|
| Reservation Order Id | `5221d455-33bf-4051-8023-625f3ce16ba7` |
| Service billed | **Azure App Service** (compute) |
| Aug 2026 monthly cost | ₹10,330 |
| Nov 2026 monthly cost (projected) | **₹15,427** |
| Monthly uplift to investigate | **+₹5,097** |

## Walkthrough (paste-ready, phone-friendly)

### 1. Open the right page
- Sign in to https://portal.azure.com
- In the top search bar type: **Reservations** → tap the first result

### 2. Find the specific reservation
- You will see a list. Look for the row whose ID starts with **`5221d455-33bf-4051-8023-625f3ce16ba7`**
- Tap it to open

### 3. Read these 6 numbers off the screen and send them to me
On the Overview page you will see:

| Label on screen | Example value | Send me |
|---|---|---|
| **Scope** | "Shared" or "Single subscription" | copy the exact text |
| **Product name** | e.g. "Reserved VM Instance, App Service P1v3" | copy the exact SKU |
| **Quantity** | e.g. "1", "2", "3" | just the number |
| **Term** | e.g. "1 year" or "3 years" | the text |
| **Purchase date** | date | the date |
| **Expiry date** | date | the date |
| **Auto-renew** | "On" or "Off" | the word |

### 4. What I will do with those 6 numbers
- If **Product name doesn't match our actual tier (S1)**: you're paying for a bigger VM than we use. Options:
  - **Exchange** for a smaller SKU → immediate refund of the difference, pro-rated
  - **Cancel** → Azure refunds the remaining term (up to ₹50,000/year limit per Azure policy)
- If **Quantity** > 1 but we only run 1 worker → same, exchange for Quantity=1
- If **Auto-renew = On** and the term is close to expiring → turn it OFF so it doesn't auto-upgrade
- If **Scope = Single subscription** → we can widen it to "Shared" to catch other compute

### 5. Expected outcome
- Best case: you had a 3-year reservation that was auto-renewed to a larger SKU in Sept 2026 during migration. We exchange → save ₹5,097/mo going forward and get a pro-rated refund on the unused portion.
- Worst case: the reservation is exactly sized to what we actually run. Then ₹5,097 is a normal price increase from Azure (prices have risen a bit) and we leave it.

---

If you'd rather not do portal steps right now, I can also pull the same info via the CLI, but it needs you (or the subscription owner) to grant my service principal the **Reservations Reader** role on the reservation scope. Portal is faster.
