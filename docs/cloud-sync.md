# Cloud synchronization client

The client is available under Settings → General → Cloud synchronization. Users select record groups and explicitly enable uploads. The app checks for updates while open and online, approximately once per minute. Non-conflicting updates are applied on the next launch or on request. Conflicts require review. Local records remain available offline.

## Deployment status

The repository does not include the `tastehealth-sync` Supabase function or an account sign-in flow. The connection check will report unavailable until a compatible service and account flow are supplied. No health records are uploaded by the connection check.

## Service data contract, version 1

The client invokes `tastehealth-sync` with a JSON body.

- `{ "operation": "connect", "version": 1 }` returns `{ "version": 1, "scope": "<account scope>" }` when the current account can use sync.
- `{ "operation": "exchange", "version": 1, "scope": "...", "groups": [...], "cursor": null, "outgoing": { ... } }` returns `{ "version": 1, "scope": "...", "cursor": "...", "acceptedIds": [...], "incoming": { ... } }`.

The scope must refer to the same account throughout an exchange. The service must reject a mismatched scope before processing changes. The cursor identifies the position after the returned changes. A null cursor requests the initial available records for the selected groups.

Both packages use the `tastehealth-changes` format from the offline sync engine. Each change has an ID, storage key, optional record ID, previous value and new value. A null new value means deletion. The service should treat repeated change IDs as the same change, accept changes whose previous value matches the current value, and return current versions of conflicting records for review. Accepted IDs must come from the outgoing package. Return at most one incoming change per record in a response, with its value at the returned cursor.

The client retains unaccepted changes and advances its cursor after staged updates are reviewed. Disconnecting removes the local cloud queue and leaves local health records intact.

Run `npm run test:cloud` for the client coordinator tests using an in-memory transport.
