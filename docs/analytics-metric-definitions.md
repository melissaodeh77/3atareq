# Analytics metric definitions

The connected dashboard uses the operational scopes documented in the [analytics API](admin-analytics-api.md). The original synthetic demonstration uses the definitions below. The strict connected funnel uses the lifetime first recorded cookie and displays view-through attribution independently.

| Measure                                | Definition                                                                                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registered profiles                    | Distinct validated profiles in the directory, lifetime                                                                                                                      |
| Active customers                       | Distinct customers with at least one eligible receipt in the reporting scope                                                                                                |
| Eligible recorded value                | Sum of eligible final transaction totals, integer ILS minor units                                                                                                           |
| Drink or cookie transactions           | Distinct eligible receipts with a line in that category. Categories may overlap                                                                                             |
| Cookie adoption among coffee customers | In-scope drink customers who also have an in-scope cookie receipt divided by in-scope drink customers                                                                       |
| First recorded cookie                  | First currently eligible cookie receipt in lifetime history, included when that receipt lies in scope                                                                       |
| Repeat cookie customer rate            | In-scope cookie customers with at least two distinct in-scope cookie receipts divided by all in-scope cookie customers                                                      |
| Time to repeat                         | Mean elapsed days between the first two in-scope cookie receipts among in-scope repeat customers                                                                            |
| Product repeat                         | Customers with multiple distinct matching product receipts within scope divided by customers with one or more matching product receipts. These are observed in-period rates |
| Drink attachment                       | Eligible receipts with a given drink and any cookie divided by eligible receipts with the drink                                                                             |
| Pair count                             | Once per distinct drink and cookie combination per receipt. A multi-product receipt can contribute different combinations                                                   |
| Branch visit and attachment            | Distinct customers are counted within each branch. Drink and cookie receipt counts and attachment use that branch's eligible transactions                                   |
| CTR                                    | Viewed recommendation instances with a click divided by unique viewed instances                                                                                             |
| View conversion                        | Unique viewed references with a valid attributed purchase divided by viewed references                                                                                      |
| Click conversion                       | Unique clicked references with a click-through purchase divided by clicked references                                                                                       |
| Feedback response                      | Currently valid ratings created within seven days divided by mature eligible purchase-product experiences. First-cookie status comes from lifetime history                  |
| Certificates                           | Issued and revoked are current lifetime status counts. Historical issue counts retain revoked rows                                                                          |
| Previous period                        | Equivalent preceding dates with the same non-date filters. An empty observed base displays unavailable                                                                      |

For the customer directory, inactivity means at least 30 Hebron business days since the most recent eligible purchase. This reporting label leaves the recommendation engine segments intact.

The purchase date controls the transaction cohort. Product filtering keeps receipts containing the selected item, so other products on those receipts remain in transaction analysis. Recommendation breakdowns use generated instances and events in scope. Branch filtering uses customers with eligible activity in that branch. Attributed purchases additionally must belong to the filtered receipt scope. First purchase flags continue to come from lifetime data. Feedback repeat analysis uses the last feedback write as its starting time, a mature 30-day window, and subsequent purchases in lifetime history. Empty denominators display unavailable where the read model returns null.

All administrative metrics represent browser-local demonstration data. [Tracking rules](recommendation-tracking.md) · [Feedback measurement](feedback-analytics.md)
