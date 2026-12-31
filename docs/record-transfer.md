# Record transfer

Open Settings → General → Move records between devices. Select the groups to export, then save the JSON file on the web or choose a destination in the Android share sheet. On the other device, select the file, review the preview and merge.

Records with matching IDs retain the local version. Settings and wearable summaries are imported when absent. Replacing existing settings requires selecting the replacement option. The app reloads after a successful merge.

Backups can contain sensitive health information and embedded photos. Profile and imported wearable data are excluded by default. Nutrition preferences, including allergies, are included with the optional profile group. Store and transfer files privately.

This workflow is manual and supports files up to 15 MB. It does not provide account login, automatic cloud synchronization, deletion propagation or conflict resolution across devices.

Run `npm run test:transfer` to check the merge behavior.
