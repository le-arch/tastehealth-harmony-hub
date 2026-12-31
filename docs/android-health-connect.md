# Android app and Health Connect

The Android project wraps the existing React application with Capacitor. The web and desktop versions remain available through Vite.

## Build locally

Use Node 22 or newer, Java 21, Android Studio with Android SDK 36 and Build Tools 36, and the Android SDK platform tools.

```sh
npm ci --legacy-peer-deps
npm run build
npx cap sync android
npx cap open android
```

In Android Studio, select a device and run the app. For a command-line debug build, run `./gradlew assembleDebug` from the `android` directory. The debug APK is produced under `android/app/build/outputs/apk/debug/`.

The package ID is currently `com.tastehealth.app`. Confirm ownership and choose the final ID before publishing to Google Play.

## Try Health Connect

1. On a supported Android device, install or enable Health Connect. Availability depends on the device and Android version.
2. Configure a compatible app such as Samsung Health to share the desired records with Health Connect.
3. Open TasteHealth Settings, choose the data types and select **Allow access and import**.
4. Grant the desired permissions in Android's dialog. The dashboard displays the imported summary.
5. Open Progress → Overview to view activity trends, recent workouts and optional activity goals. Choose the manual or Health Connect workout source when saving goals.
5. Use Settings to refresh, remove the local imported summary or open Health Connect settings to manage permissions.

The import is foreground and manual. Steps use Health Connect's daily aggregates for up to 14 calendar days. Sleep, heart rate and weight retain the latest reading per day, subject to the plugin's 5,000 sample limit. Workouts are imported separately. The trends view merges overlapping workout intervals for daily totals and assigns sessions to their starting day. Sleep is the duration of the latest session ending that day. Missing days are excluded from averages. Imported data stays separate from manual logs. The current implementation does not sync these records to an account or write to Health Connect.

Activity goals are optional and stored locally. Refresh imports from Settings to update wearable data. The trends view provides descriptive summaries and goal progress, without medical interpretation. Web and iOS users can use manual exercise logs and goals. HealthKit integration is not enabled.

## Before release

- Test permission denial, revocation, absent providers and multiple data sources on physical devices.
- Review and publish the health-data privacy policy at `public/privacypolicy.html` and provide the appropriate policy and health-app declarations in Play Console.
- Set the final application ID and release version, and prepare the release signing process.
- Implement account synchronization and iOS HealthKit as subsequent work.
