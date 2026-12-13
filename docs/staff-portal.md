# Staff portal

Open [the staff portal](http://localhost:5173/staff), select a fictional cashier and an active branch, and start a session. The branch and staff label remain visible. The branch overview uses actual staff-authored receipts from today's Asia/Hebron business date. The value is a local recorded value. Session details survive refresh in the same tab.

| Route                          | Purpose                                 |
| ------------------------------ | --------------------------------------- |
| `/staff`                       | Start session and see branch operations |
| `/staff/scan`                  | Camera, QR image or fallback code       |
| `/staff/purchases/new`         | Record products and review the purchase |
| `/staff/purchases`             | Filter branch staff transactions        |
| `/staff/purchases/:purchaseId` | Receipt and confirmed status changes    |
| `/staff/settings`              | Change or end the demo session          |

Staff only resolve a customer through a currently usable token. Resolution shows a nickname, limited reference, and eligible visit count. Receipt management uses the chosen branch. The screens and sessions are an explicitly local prototype. Server-side role authorization and branch enforcement are future requirements.
