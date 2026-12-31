# TasteHealth Android-first foundation

## Available now

- The dashboard shows daily calories, sleep, exercise and water from existing logs.
- Browse earlier days or open the corresponding tracker.
- Production web builds include an installable web app manifest and an offline application shell.
- Existing React routes and local records remain in place.

## Running the production web app

Run `npm run build` followed by `npm run preview`. Open the displayed local address and visit the dashboard. The browser can offer installation when its install criteria are met. Service workers require HTTPS or localhost and are enabled only in production builds.

Visit the app online once and allow the service worker to finish installing before testing offline. The shell, bundled assets and locally saved logs can then be used offline. Remote translation, remote services and most public recipe images require a connection. Configure the production host to serve `index.html` for application routes such as `/dashboard` and `/progress`.

## Remaining platform work

1. Verify the Capacitor Android and Health Connect integrations on physical devices.
2. Extend handling for changes to imported records and source attribution.
3. Add account-based synchronization and an offline queue for cross-device records.
4. Add the iOS HealthKit integration and verify it on supported Apple devices.

The web installation currently runs in the browser environment. It cannot read Health Connect or HealthKit records directly. Existing logs are stored on the current device and do not yet synchronize across devices.
