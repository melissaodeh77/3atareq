# Development purchase simulator

Run `npm run dev` and complete onboarding in the browser once. Open `http://localhost:5173/dev/purchase-simulator` using the Vite port printed by the command. The active local demo customer is shown at the top. The same browser origin and port must be used for the customer pages.

For a manual transaction, choose a demonstration branch, enter a purchase time in Asia/Hebron, add product lines and quantities, and optionally enter a decimal ILS discount for testing. Select transaction and simulated-verification states independently. The simulator computes line and transaction totals and generates a reference. After a successful submission, change the inputs before submitting another transaction. Manage status or verification in the list below the simulator. Customer pages reflect current stored records.

| Scenario              | Contents                                                                            |
| --------------------- | ----------------------------------------------------------------------------------- |
| New customer          | Zero purchases                                                                      |
| Coffee only           | Eight cappuccino and two latte transactions                                         |
| First cookie          | Coffee-only history and one additional drink-and-chocolate-chunk transaction        |
| Repeat cookie         | Repeated chocolate chunk plus other cookie types and multiple branches              |
| Certificate threshold | Fifteen eligible purchases                                                          |
| Mixed states          | One eligible purchase plus pending, cancelled, fully refunded and rejected examples |
| Multiple products     | One purchase covering three drink units and five cookie units                       |

Replacing or clearing an existing history requires confirmation. Reset demo purchases removes only the active customer's demo records. Scenario generation is deterministic for a given customer and reference timestamp. The manual form uses its current minute in the business timezone by default.

Phase 5 feedback opportunities follow simulator status changes. A refund retains an invalidated review. Replacing or clearing history removes reviews and prompts whose original purchase-product no longer exists. [Feedback inspector](feedback-inspector.md)

The route and its lazy import use Vite's `import.meta.env.DEV` condition. Normal production builds exclude the simulator route and module. Playwright runs a separate local Vite dev server on port 4174 to exercise the simulator and a production preview on port 4173 to verify exclusion. The simulator is a development convenience. Commercial purchases require backend authentication, authorization, and verification.

Recommendation tests reuse these same records. Preset dates begin ten days before the reference clock, with twelve-hour intervals to exercise recent purchase behavior. The recommendation inspector can preview a later business date to simulate inactivity. Replacing purchases recomputes associations from the remaining eligible records. [Recommendation inspector](recommendation-inspector.md)
