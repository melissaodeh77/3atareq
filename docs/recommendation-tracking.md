# Local recommendation tracking and attribution

Events carry a scoped recommendation ID, event ID, timestamp, type, and surface. The customer, recommendation type and product are resolved from the owning bucket and referenced recommendation. Event types are generation, impression, CTA click, save, unsave, dismissal, and offer view. A generation is part of creating an instance. A click requires an explicit CTA activation. Save and unsave record actual state transitions.

IntersectionObserver requires at least 50% of the pairing to remain visible for one continuous second in a visible browser tab. Switching away or dropping below the threshold clears the timer. The offer block is observed separately. Impressions, clicks, dismissals and offer views deduplicate for the lifetime of each instance per surface. Generation deduplicates through atomic repository reconciliation. Tracking remains local to the opt-in demo.

## Purchase association

The Phase 3 eligibility service supplies valid, verified-in-simulation purchases for the active customer. A qualifying impression or click must occur strictly before the purchase. The inclusive attribution window is seven elapsed days from that event. The event must be inside the recommendation's validity. A subsequent purchase can remain attributable after recommendation expiry if the event qualifies. A purchase on or after the recommendation's dismissal is excluded. Earlier opt-in touches remain historical after opt-out.

A purchase must contain the recommended cookie. Choose at most one association per purchase by latest qualifying click, then latest impression, then stable recommendation ID. Full pairing requires the drink in the same transaction. The first-cookie flag uses the first eligible cookie purchase chronologically, including unmatched purchases. Offer matching requires linked offer validity, full pairing, and a purchase at or before the linked recommendation was superseded. This records an association with a demonstration offer and issues no discount or coupon.

Attributions are recomputed from persisted interactions and current eligible purchases, so a refund, cancellation, rejected verification, or scenario replacement cannot leave a stale conversion. Customer reset removes the source records. Derived records remain reproducible after refresh without an independent stored counter.

Staff receipts enter the same purchase attribution calculation. Administrative analytics use in-scope unique recommendation references and keep the ordered click funnel alongside view-through associations. [Metric definitions](analytics-metric-definitions.md)

## Local metrics

Counts include generated instances, unique viewed and clicked instances, total qualified impressions and clicks, currently saved and dismissed instances, attributed first and repeat cookie purchases, full pairings, and offer matches. Click-through rate divides the viewed instances that were clicked by all viewed instances. Conversion rate divides viewed instances with an attribution by all viewed instances. Click-to-purchase divides clicked instances with a click-through association by all clicked instances. Empty denominators yield zero. These are cohort-aligned descriptive rates for the current demo profile. Association cannot establish causality. Production needs authenticated, server-authoritative events, reporting windows, consent controls and cohort definitions.
