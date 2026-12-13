# Local feedback analytics

The administrative dashboard applies current receipt and report filters after resolving lifetime first-cookie experiences. Its read models display counts, reason frequencies and mature response cohorts without private comments. [Metric definitions](analytics-metric-definitions.md)

`feedbackAnalytics()` is a pure selector for Phase 9. It deduplicates and validates purchase eligibility through the Phase 3 behavior service, joins private feedback to matching purchase-product experiences, and derives branches from the eligible purchase. Each valid review counts once at its current rating. Edits replace the active value. Invalidated or removed feedback contributes zero samples.

## Satisfaction

Count valid submissions and distinct contributing customers, then divide the sum of ratings by the valid count for the average. The five rating buckets count ratings 1 through 5. Positive (4–5), neutral (3), and negative (1–2) rates each divide their bucket count by the same valid sample. Reason distributions retain reason code and sentiment independently. Improvement reasons are sorted by frequency with stable ties. Product and branch breakdowns retain sample counts, summaries, and reason distributions. Empty averages and rates return null.

## Response cohorts

The default observation window is 7 elapsed days. The denominator contains eligible purchase-product experiences whose full window has elapsed. The numerator counts those experiences with currently valid feedback originally submitted no later than the end of the window. In a transaction with three Chocolate Chunk Cookies and one Oat Cookie, the denominator can increase by two. Late ratings remain in satisfaction metrics. The first-experience response cohort uses only products in each customer's first eligible cookie-containing transaction. Product response uses the same window and definitions.

## Repeat purchase cohorts

For each customer-product pair, select the latest valid feedback observation using its most recent write timestamp. Include the cohort only when the complete 30-day observation window has elapsed. A qualifying repeat belongs to the same customer, contains the same cookie, occurs in a distinct eligible transaction strictly after the observation, and falls within 30 elapsed days. Report the earliest qualifying repeat and elapsed time in milliseconds. Edits start a new observation because the demo stores the current rating and the updated timestamp. A purchase before that timestamp does not count for the edited rating.

These are local demonstration measures. Small samples and immature cohorts limit interpretation. Branch differences or repeat purchases cannot establish that branch performance or a rating caused an outcome. Phase 9 would read validated, appropriately scoped reporting data from an authoritative service with privacy protections and server-owned event history.
