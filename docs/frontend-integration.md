# Frontend integration

The following flow describes the browser demo. A separate NestJS REST API is available for authoritative server workflows. Phase 13 will connect the routes. [Frontend API contracts](frontend-api-contracts.md) · [Phase 13 plan](phase-13-integration-plan.md)

A confirmed staff purchase is written to the same purchase repository as the development simulator. Customer-facing purchase history and all behavioral calculations use those records. The checkout-free staff form captures a completed local sale, and a refund or cancellation updates its status and audit details. Same-origin storage events reconcile open customer and administrative tabs.

The purchase repository supplies the one eligibility source for journey, recommendations, satisfaction, attribution and certificate progress. Feedback opportunities are derived after a purchased cookie appears. Recommendation tracking retains historical interactions when a new action supersedes a current recommendation. Purchase attribution is derived from qualifying history and current eligibility. Reconciliation recomputes feedback validity and excludes revoked certificates from current achievements. Product availability changes apply to new staff and recommendation decisions while preserving purchase snapshots.

Customer reset scopes the active profile, directory, purchases, verification tokens, recommendation history, offers, feedback and certificate. A profile reset and synthetic batch reset use separate scopes. Phase 6 notification data is unavailable in this workspace. Future notification integration should subscribe to eligible issuance and purchases using source-owned events.
