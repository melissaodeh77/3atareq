# Development dataset control

Run the project in development and open [Demo control](http://localhost:5173/dev/demo-control). Choose a size, integer seed and ISO UTC reference time, then generate. Supported sizes are 12, 280 and 480 profiles. Reference time and seed determine profile IDs, purchases, eligible and ineligible statuses, linkable exposures, feedback and certificates. Generated data is separate from the existing user's profile and is clearly labeled synthetic.

Replacing or resetting a generated batch requires confirmation. The manifest scopes the operation to its synthetic IDs. Existing unrelated profiles, receipts and histories stay in place. If the active profile belongs to the batch, the tool restores the saved original profile or clears the active selection. Repository writes are coordinated with rollback for observed errors. Browser storage does not provide an atomic multi-key transaction across every tab, so use a single presentation operator for replacements.

This route and generator are only registered in a Vite development build. The default production build starts from the existing local state and never auto-generates demo records.
