# Development recommendation inspector

With `npm run dev`, finish a demo profile and enable personalized suggestions in onboarding or account settings. Open `http://localhost:5173/dev/recommendation-inspector` from the same browser and origin. The inspector shows declared and observed values, segmentation, ranking and exclusions, the active and projected recommendation, offer state, lifecycle, events, attributions and local cohort metrics.

Recalculate uses the actual clock and catalog. The Asia/Hebron preview clock and unavailable-cookie toggle are read-only, scoped to this page, and leave live history untouched. Move the preview clock past the active expiry or to at least 14 business days after the last cookie purchase to inspect replacement and reactivation. Reset requires confirmation and clears the active customer's recommendation records, interactions, and offer. The automatic coordinator can generate a fresh eligible pairing after reset.

Use the existing purchase simulator for new, coffee-only, first-cookie, repeat, threshold, mixed and multi-item scenarios. Data is historical relative to scenario generation and recent enough to exercise first-to-repeat separately from reactivation. For attribution, load coffee-only, scroll the home recommendation into view until the impression qualifies, click its details, and create a later completed simulated-verified purchase with the suggested cookie. Include the paired drink to see the full-pairing flag. Switch the purchase to refunded to observe removal of the association.

Candidate ranking and time previews include current valid feedback, explicit favorites, and active cookie avoidance. Open Feedback Inspector for purchase-linked records, prompt timing, and satisfaction metrics. [Feedback inspector](feedback-inspector.md)

Vite conditionally registers and imports the inspector only in development. The default production route and bundle are excluded. Development restrictions are for tooling visibility. Browser storage is editable and represents no commercial verification.
