export const GITHUB_APK_WORKFLOW_YML = `name: Build MyTask AI Android APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Setup Java 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Install dependencies & build web bundle
        run: |
          npm install
          npm install -D @capacitor/cli @capacitor/android
          npm run build

      - name: Generate Android Capacitor project & inject Lock-Screen Notification permissions
        run: |
          npx cap add android
          MANIFEST="android/app/src/main/AndroidManifest.xml"
          python3 - << 'EOF'
          with open("android/app/src/main/AndroidManifest.xml", "r", encoding="utf-8") as f:
              xml = f.read()
          perms = """    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
              <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
              <uses-permission android:name="android.permission.USE_EXACT_ALARM" />
              <uses-permission android:name="android.permission.WAKE_LOCK" />
              <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
              <uses-permission android:name="android.permission.VIBRATE" />
              <uses-permission android:name="android.permission.RECORD_AUDIO" />"""
          if "POST_NOTIFICATIONS" not in xml:
              xml = xml.replace("<application", perms + "\\n    <application", 1)
          with open("android/app/src/main/AndroidManifest.xml", "w", encoding="utf-8") as f:
              f.write(xml)
          EOF
          npx cap sync android

      - name: Compile Android Debug APK
        working-directory: android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: MyTask-AI-Android-APK
          path: android/app/build/outputs/apk/debug/app-debug.apk
`;

export const APK_BUILD_GUIDE_MD = `# MyTask AI — Android APK Build Guide (Lock-Screen Notifications Included)

Is project mein **Capacitor + @capacitor/local-notifications** aur Android exact-alarm permissions (\`POST_NOTIFICATIONS\`, \`SCHEDULE_EXACT_ALARM\`, \`USE_EXACT_ALARM\`, \`WAKE_LOCK\`, \`RECEIVE_BOOT_COMPLETED\`) pehle se configured hain taake **mobile ki screen lock hone par bhi task ka notification banner & sound bajay**.

---

## Method 1: Free Cloud APK Build (Bina Android Studio ke — 3 Minute Mein!)

1. [GitHub.com](https://github.com) par ek naya free repository banayein (e.g. \`mytask-ai-apk\`).
2. Is ZIP (\`MyTask-AI-APK-Builder.zip\`) ko extract karein aur saari files (including \`.github/workflows/build-apk.yml\`) GitHub repository mein upload / push kar dein.
3. Repository ke **Actions** tab mein jayein -> **"Build MyTask AI Android APK"** workflow par click karein -> **"Run workflow"** dabayein.
4. ~3 minute baad workflow green tick (✓) ho jayega. Niche **Artifacts** section mein **\`MyTask-AI-Android-APK\`** par click karke **\`app-debug.apk\`** download karein aur apne mobile mein install kar lein!

---

## Method 2: Apne PC par Android Studio se APK Banayein

\`\`\`bash
npm install
npm install -D @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
npx cap open android
\`\`\`

Android Studio open hone par:
- \`android/app/src/main/AndroidManifest.xml\` mein check karein ke yeh permissions mojood hon:
  - \`android.permission.POST_NOTIFICATIONS\`
  - \`android.permission.SCHEDULE_EXACT_ALARM\`
  - \`android.permission.WAKE_LOCK\`
  - \`android.permission.RECEIVE_BOOT_COMPLETED\`
  - \`android.permission.RECORD_AUDIO\`
- Top menu se **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** par click karein.

---

## Mobile Install Ke Baad Zaroori Setting (Lock-Screen Banner ke liye)

APK install karne ke baad mobile ki **Settings -> Apps -> MyTask AI** mein ja kar:
1. **Notifications -> Allow notifications + Show on Lock screen** ko **ON** karein.
2. **Alarms & reminders** permission ko **Allow** karein.
3. (Xiaomi/Redmi/Vivo/Oppo par) **Autostart** ON aur **Battery Saver -> No restrictions** set karein taake screen lock hone par bhi exact time par banner aaye!
`;
