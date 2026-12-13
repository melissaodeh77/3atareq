# Presentation guide

Use demo mode for the five-minute presentation. Spend the first minute on the coffee-only customer, two minutes on the staff QR purchase and review, the fourth minute on the conversion funnel and the last minute on the certificate and location simulator. The demo dataset lives in the browser. The connected browser tests create their own synthetic MongoDB fixtures for authentic role and purchase flows.

1. From the repository root, start the project with `npm run dev`.
2. Open [Demo control](http://localhost:5173/dev/demo-control) and generate a small or standard dataset. Keep tabs on the same browser profile and origin.
3. Select **Nour the cappuccino regular**. Scroll the [customer home](http://localhost:5173/app) suggestion into view for at least one second and open Pairing details.
4. Open [Purchase QR](http://localhost:5173/app/purchase-qr) and generate a code after the recommendation interactions. Open [Staff](http://localhost:5173/staff) in another tab, start an Academy session and scan the customer QR image or resolve the fallback.
5. Record Cappuccino with the suggested cookie, review, and confirm. The new receipt appears in [customer purchases](http://localhost:5173/app/purchases). Open its feedback form and submit a rating.
6. Open [the admin cookie funnel](http://localhost:5173/admin/funnel), [recommendation performance](http://localhost:5173/admin/recommendations), and [feedback analytics](http://localhost:5173/admin/feedback). The [recommendation inspector](http://localhost:5173/dev/recommendation-inspector) shows the purchase reference and association.
7. To show the milestone, return to Demo control and select **Mira near the milestone**. Record a separate staff purchase with a freshly generated code. Open [the certificate](http://localhost:5173/app/certificate), see the fifteenth visit, and save the PNG and PDF.
8. To show reconciliation, refund the new receipt from Staff. The receipt stays visible with refund status. A customer issued a certificate at exactly 15 visits returns to 14 after one eligible refund. The affected feedback and recommendation attribution leave eligible metrics.
9. Review the [dashboard](http://localhost:5173/admin), apply filters, and [export a report](http://localhost:5173/admin/reports). Open Demo control and use **Reset generated dataset** with confirmation when the presentation is complete.
