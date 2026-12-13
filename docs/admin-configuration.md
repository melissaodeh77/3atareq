# Local administrative configuration

Manage products at `http://localhost:5173/admin/products`, branches at `http://localhost:5173/admin/branches`, and recommendation policy at `http://localhost:5173/admin/settings`.

Catalog products have stable identifiers, a fixed category, Arabic and English names, an integer minor-unit price and optional local illustrative imagery. Products and branches can be deactivated with confirmation and activated later. Receipts retain names, prices and branch snapshots. Inactive products are excluded from staff selection and live recommendation actionability. An inactive branch cannot record a new staff purchase. Branch coordinate status remains unverified.

Settings include evidence minimum, reactivation, recommendation validity, dismissal, negative feedback avoidance, first-offer enablement and percentage, future offer duration and ranked drink-cookie pairings. Inputs are validated against limits and catalog categories. Each save increments a revision. Existing recommendation evidence, events and offer terms retain their original values. Current catalog availability and preference consent are applied to customer-facing recommendations.
