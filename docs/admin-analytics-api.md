# Operational analytics

`GET /api/v1/admin/analytics` returns grouped data for the administrator dashboard. `GET /api/v1/admin/analytics/report` returns a CSV with the same reporting filters and aggregate sections for executive measures, the funnel, purchase trends, products, branches, pairings, recommendations, feedback, notifications, and certificates. Both require the administrator role. The request accepts `from`, `through`, `branchId`, `productId` and `status`. Dates use inclusive `YYYY-MM-DD` business days in `Asia/Hebron`. The default is the past 30 business dates, including today. The maximum range is 92 days. The dashboard indicates unavailable rates when their denominators are zero.

The purchase pipeline aggregates verified completed staff-recorded receipts for eligible metrics and excludes synthetic records. Purchase status and product/branch scope drive the reported purchase series. Recommendation generation and participation are account-wide. A branch can scope associated receipts but cannot attribute a general impression to a branch, so branch-scoped executive recommendation rates are unavailable. Customer and certificate counts are account-wide. Notification metrics use only retained events. Aggregates use capped result sets and query time limits.

The coffee cohort starts at a qualifying coffee receipt during the selected period. A first-trial recommendation must be generated after that entry and before the customer's first eligible recorded cookie receipt. The pipeline retrieves eligible cookie history before the end of the period, including history before the report start. The strict funnel requires an impression before an interaction and a click-through attribution on the lifetime first cookie receipt. The next eligible cookie receipt makes up the repeat stage. View-through associations are shown independently. The date window can leave recent customers with less time to progress. Attribution describes an observed association.

The executive card reports recorded purchase value in ILS. It represents recorded transactions rather than settled accounting revenue. Product quantities are line quantities while attachment uses receipt counts. Feedback counts include only reviews tied to eligible receipts. The response denominator is eligible cookie purchase-product lines. Certificate issuance counts come from stored recognition records. Product and branch analytics retain purchase-line identifiers, with the UI resolving catalog names and historical snapshots remaining on receipts.

The comparison uses the immediately preceding period of equal length and the same product and branch filters. It reports relative change in eligible transaction count, recorded value, and transactions containing cookies. Transaction charts group timestamps by business day and hour. The repeat measure for each product counts customers who had at least two eligible receipts containing that product in the selected period. Branch-level first-cookie counts assign the earliest lifetime eligible cookie receipt to its recorded branch and then apply the report's scope.

The certificate cohort uses all eligible purchases before the end of the report, independent of the branch and product filters. Approaching customers have 10–14 eligible purchases. The milestone completion denominator is customers with at least one eligible receipt. Feedback satisfaction groups ratings of 4–5, 3, and 1–2 and reports the sample size for each product and branch.

```mermaid
flowchart LR
  P[Eligible receipts] --> A[MongoDB aggregate pipelines]
  R[Recommendations, events and attributions] --> A
  F[Purchase-linked feedback] --> A
  N[Retained notification events] --> A
  C[Certificates and customer preferences] --> A
  A --> S[Admin aggregate response]
  S --> D[Dashboard, funnel and CSV]
```
