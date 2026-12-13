# Staff purchase workflow

Resolve the customer's current code. A valid branch session can record active drinks, cookies and other catalog items. The receipt builder shares integer-minor-unit validation and snapshots with the purchase domain. It requires positive integer quantities, supports a local optional discount, and computes subtotal and total from stored product prices. The review shows the actor, branch, customer and transaction reference. Confirmation refreshes the relevant stores and revalidates scope, availability, expiry and price snapshots.

A staff receipt uses `demo-staff`, verified completion, actor reference, branch-name snapshot and the token reference. No payment takes place through this experience. The preserved product name and unit price identify what was recorded at the time. Source `demo-simulator` remains readable in the existing storage schema.

A recorded staff receipt can move from completed to cancelled or fully refunded after explicit confirmation and selection of a reason. The recorded transition holds the staff ID, reason and timestamp. Normal staff operations preserve the receipt. The change recomputes eligibility, attribution, taste, recommendations, certificate state, and administrative metrics. Partial refunds are outside the demo. The development purchase simulator remains a separate controlled fixture tool.
