# Shared demonstration data

Existing local keys for active customer, purchases, recommendation history and feedback retain their formats. New purchase fields are optional for old receipts. Staff purchases include a staff actor, a branch-name snapshot, a token reference and optional transition audit. Runtime decoders continue to validate old and new records.

The profile directory at `atareeq.customer-directory.v1` registers completed profile snapshots on use. The active profile remains in the Phase 2 key. Presentation personas switch the active profile explicitly. Customer purchase, feedback, certificate and recommendation screens are scoped to that profile. Admin reads the directory through a typed repository. Staff resolves a customer only with a supported code. Soft-deactivated catalog entries remain in the catalog and snapshots.

Additional versioned namespaces hold local commerce configuration, certificates and tokens. Staff sessions use sessionStorage. Change notifications drive same-tab views, and storage events refresh source records in same-origin tabs. Staff writes reload authoritative local snapshots and use a Web Lock when available. Storage failure is visible to the user. Ordinary customer demos can operate in memory where existing repositories support it. Recording a staff sale requires a durable local write.
