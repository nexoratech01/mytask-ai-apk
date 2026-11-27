# MyTask AI — Android APK Build Guide (Lock-Screen Notifications Included)

Is project mein **Capacitor + @capacitor/local-notifications** aur Android exact-alarm permissions (`POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`) pehle se configured hain taake **mobile ki screen lock hone par bhi task ka notification banner & sound bajay**.

---

## Method 1: Free Cloud APK Build (Bina Android Studio ke — 3 Minute Mein!)

1. [GitHub.com](https://github.com) par ek naya free repository banayein (e.g. `mytask-ai-apk`).
2. Is ZIP (`MyTask-AI-APK-Builder.zip`) ko extract karein aur saari files (including `.github/workflows/build-apk.yml`) GitHub repository mein upload / push kar dein.
3. Repository ke **Actions** tab mein jayein -> **"Build MyTask AI Android APK"** workflow par click karein -> **"Run workflow"** dabayein.
4. ~3 minute baad workflow green tick (✓) ho jayega. Niche **Artifacts** section mein **`MyTask-AI-Android-APK`** par click karke **`app-debug.apk`** download karein aur apne mobile mein install kar lein!

---

## Method 2: Apne PC par Android Studio se APK Banayein

```bash
npm install
npm install -D @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Android Studio open hone par:
- `android/app/src/main/AndroidManifest.xml` mein check karein ke yeh permissions mojood hon:
  - `android.permission.POST_NOTIFICATIONS`
  - `android.permission.SCHEDULE_EXACT_ALARM`
  - `android.permission.WAKE_LOCK`
  - `android.permission.RECEIVE_BOOT_COMPLETED`
  - `android.permission.RECORD_AUDIO`
- Top menu se **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** par click karein.

---

## Mobile Install Ke Baad Zaroori Setting (Lock-Screen Banner ke liye)

APK install karne ke baad mobile ki **Settings -> Apps -> MyTask AI** mein ja kar:
1. **Notifications -> Allow notifications + Show on Lock screen** ko **ON** karein.
2. **Alarms & reminders** permission ko **Allow** karein.
3. (Xiaomi/Redmi/Vivo/Oppo par) **Autostart** ON aur **Battery Saver -> No restrictions** set karein taake screen lock hone par bhi exact time par banner aaye!
