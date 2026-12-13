# Development feedback inspector

Start the local project with `npm run dev`, complete a demo profile, and open `http://localhost:5173/dev/feedback-inspector`. The page lists the current customer's eligible cookie purchases, pending opportunities, prompt actions, current and invalidated feedback, explicit and observed preferences, evidence strength, avoidance, recommendation candidate reasons, and calculated local satisfaction metrics. Links open the same rating routes used by the customer interface.

Use the Hebron preview clock to inspect prompt delay, cooldown, expiration, and avoidance without advancing the customer clock or writing history. Use current time to restore the preview. The purchase simulator and recommendation inspector are linked. The latter uses feedback in its previews and continues to display Phase 4 purchase attribution. The reset action requires confirmation and clears the active customer's feedback, prompts, and preference selected through Cookie Experiences.

## Demonstration scenarios

| Scenario | Setup and expected observation                                                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A        | Load New or Coffee only for no feedback opportunities.                                                                        |
| B        | Create one verified chocolate cookie purchase. The manual form is available before the 60-minute prompt delay.                |
| C        | Rate it five stars. Inspect positive evidence and unchanged verified visits.                                                  |
| D        | Rate it two stars. Inspect temporary exclusion and a compatible alternative.                                                  |
| E        | Create one transaction with three chocolate cookies and one oat cookie. Two opportunities appear.                             |
| F        | Edit the two-star rating to five stars. One identity remains and avoidance is removed from the current evidence.              |
| G        | Purchase chocolate most often, rate double chocolate highest, and select oat as favorite. Inspect the three distinct fields.  |
| H        | Refund an associated purchase. Inspect invalidated history and zero contribution from that feedback.                          |
| I        | Turn off personalized recommendations in Account. Feedback remains available with no personalized recommendation or tracking. |
| J        | Reset the demo profile in Account. Its feedback, prompts, purchased experiences, and recommendations clear.                   |
| K        | Rate each active cookie at one or two stars in an eligible purchase. No suitable automatic pairing remains during avoidance.  |

Use the existing manual builder or presets to create purchase data, then submit ratings through the customer form. Inspector data and clock controls are development-only. The production router and build exclude the inspector and simulator.
