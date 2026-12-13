# Cookie taste profile

The taste selector combines existing purchase behavior with currently valid ratings, structured reason counts, and the declared cookie preference. It exposes cookie transaction counts, distinct and rated product counts, first and latest purchases, per-product latest and average ratings, positive, neutral, and negative counts, reason totals, and active avoidance expiry.

An average uses one current rating per purchase-product. Ratings 5, 3, and 4 average 4.0. Editing the 3 to a 5 changes the average to 4.67 with the same sample size. Unrated cookies have a null average. Latest means the most recently submitted or updated valid rating. Ties use original submission time and stable feedback identity. The highest-rated cookie uses average, sample size, most recent update, and stable product ID in that order. Display the sample count with the average. Evidence bands are zero (none), one (emerging), two (developing), and three or more (established). The labels describe the sample size.

## Three independent facts

Most purchased uses the existing Phase 3 total quantity signal. Highest rated uses valid feedback. The explicit favorite uses the existing `declared.favoriteCookie`. An existing onboarding/profile choice remains in place until explicitly changed. The Cookie Experiences selector offers tried catalog cookies plus the currently selected cookie and stamps a selection in `favoriteCookieSelection` for the journey milestone. Saving the same already timestamped favorite retains its timestamp. Removing it clears the single preference and its metadata. Historical cookie purchases remain visible and rateable. Existing choices without their own timestamps do not generate milestones.

Buying a cookie frequently is purchase evidence. Choosing a favorite is declared preference. A low rating can coexist with a favorite selection, and Cookie Experiences displays the conflict.

## Ranking and recommendation lifecycle

Phase 4 still orders recommendation types by segment and priority. Phase 5 adjusts the existing within-type ranking. A latest valid 5 adds 25 and a 4 adds 15. A 3 adds zero. A currently eligible favorite with explicit selection metadata uses a 20-point boost in place of the 5-point legacy declared-choice boost. New selections in Account and Cookie Experiences record their own source. The recommendation reason codes record positive, neutral, or negative latest ratings, explicit favorite, leading rating, limited evidence, and alternatives.

Availability, personalization consent, dismissal cooldown, and the established type and frequency rules still apply. A latest 1 or 2 excludes the cookie from automatic suggestions for 30 elapsed days from the rating's latest write. A newer positive or neutral rating, an edit, a deletion, or an eligibility change recomputes avoidance from the current valid evidence. No eligible alternative yields the existing neutral empty state. Compatible products retain their pairing score. Active feedback avoidance supersedes contradictory favorite and pairing signals.

An equivalent recommendation retains its identity, creation evidence, expiration, and event history when the live explanatory text changes. Current customer-facing feedback language reads from the current valid rating and current reasons. Otherwise the engine may supersede the recommendation, keeping historical tracking and purchase attribution. Saved ideas are screened for current actionability, including avoidance. Feedback is never a conversion. The Phase 4 trial offer continues to depend on a first eligible pairing opportunity. All thresholds and weights are demonstration defaults for café review.
