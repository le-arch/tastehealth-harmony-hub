# Offline change synchronization

Open Settings → General → Offline change sync. Enable local tracking and select the record groups on each device. Profile and wearable data are excluded by default. The queue is stored in the device's local IndexedDB and changes are checked while the app is open.

Export the next batch, transfer the file privately, and import it on the other device. Review conflicting versions before applying. After confirming the other device imported the file, mark the last file delivered. Edits made after export remain queued. Repeat in the other direction to exchange changes from both devices. Large queues are split into files up to 15 MB.

Local deletions are included in change files. If both devices changed the same record, the user chooses which version to keep. Use Queue all current records to send a fresh copy of existing records. Stopping tracking discards the queue while retaining health records.

This is a manual, two-device exchange. It does not upload files, provide account storage or run in the background. A cloud transport and account integration remain future work.

Run `npm run test:sync` for the synchronization tests.
