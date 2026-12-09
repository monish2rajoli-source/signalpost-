# Getting the SignalPost Android App (`.apk`) & Desktop App (`.exe`)

SignalPost now includes a complete **native Android project** (`/android/`) with your custom SignalPost launcher icons, dark status bar theming, hardware Back button support, and pre-configured connection to your live SignalPost backend.

---

## Option 1: Download the Android `.apk` with Zero Local Setup (Easiest — Recommended)
You do **not** need to install Android Studio:
1. Click **Export to GitHub** in AI Studio to push this project to a GitHub repository.
2. Open your repository on GitHub → click the **Actions** tab → select **Build Android APK**.
3. Wait ~3 minutes for the workflow to finish (or click **Run workflow**).
4. Scroll to **Artifacts** and download **`SignalPost-Android-APK`** (unzip it to get `app-debug.apk`).
5. Transfer `app-debug.apk` to your Android phone and tap it to install.

---

## Option 2: Build the Android `.apk` Locally in Android Studio
1. Download/export this project ZIP and extract it on your computer.
2. Run:
   ```bash
   npm install
   npm run build
   npx cap sync android
   npx cap open android
   ```
3. In Android Studio, click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

---

## Option 3: Install on Android Right Now (No APK Needed)
Open your live SignalPost URL in **Chrome** on your Android phone and tap **Install App** (or Chrome menu `⋮` → **Install app**).

---

## Building the Windows `.exe` (Laptop)
On a Windows computer with Node.js 20+ installed:
```bash
npm install
npm install -D electron electron-builder
npm run build:exe
```
The Windows installer and portable `.exe` will appear inside the `release/` folder.
