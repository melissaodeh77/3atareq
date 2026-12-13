# Foreground branch location and notifications

The customer opens **Location settings**, enables the feature, then chooses **Check my location** or **Start monitoring**. The one-time check calculates approximate distance to the nearest active verified branch. Foreground monitoring uses the browser watch and can send an in-app reminder request after a confirmed entry. A reload starts with monitoring off. Hiding the page, leaving the customer workspace, stopping monitoring, disabling location, or revoking browser permission clears the watch. A browser request and app consent are independent.

The browser uses Haversine straight-line distance in meters. Readings must be finite, at most 30 seconds old, and have reported accuracy of at most 100 m. An entry requires distance plus accuracy within 400 m for at least 10 seconds across separate readings. A gap above 30 seconds restarts dwell. Exit requires distance minus accuracy of at least 550 m. Ties use branch ID ordering. The demo development route `/dev/location-simulator` exercises these rules with synthetic locations.

The directory lists active branches including those awaiting coordinate verification. Directions are offered when a location is verified. A link opens maps with the branch's coordinates. Café management must supply and approve branch coordinates and their sources.

## Data flow and retention

The location reading remains in the browser callback's memory. The browser sends a branch ID to `POST /api/v1/customers/me/notifications/nearby`. The request is a proximity claim. Purchase, discount, and certificate eligibility use their own evidence.

The backend checks the current profile and branch in a MongoDB transaction. Both location and nearby reminder preferences must be enabled. Quiet hours run from 22:00 through 07:59 in `Asia/Hebron`. A rolling 24-hour cross-branch cooldown also enforces the minimum per branch. Proximity requests during quiet hours or cooldown are skipped.

When promotional and recommendation consent are both present, the server checks the current suggestion using the existing eligibility and avoidance rules. The notification references the established recommendation ID and links to its details. A neutral branch notice is available under nearby consent alone. The reminder contains no commercial discount.

```mermaid
flowchart LR
  A[Explicit browser action] --> B[Foreground proximity calculation]
  B --> C[Branch ID claim]
  C --> D{Server consent, branch, quiet hours and cooldown}
  D -->|Eligible| E[Persist notice and generated event]
  E --> F[Foreground banner or notification center]
  F --> G[Presented, opened and action events]
  F --> H[Owner deletes history]
  H --> I[Independent cooldown remains in effect]
```

Notice and event records expire after 30 days and history is capped at 100 per customer. Reading and action routes require the owning customer. Clear history also removes the notification events. The cooldown keeps the latest delivery time without storing the branch ID. Staff and administrators do not receive customer location histories. Background GPS and Web Push are outside the deployed feature set. [MDN Geolocation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API) · [MDN Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API)
