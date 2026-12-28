# FraudShield for Android

The live FraudShield site as an app, with the same design and animations, plus what a browser cannot do: alerts in the background and reading new SMS.

## Two editions

| | FraudShield.apk (`easy`) | FraudShield-SMS.apk (`sms`) |
|---|---|---|
| Full site, same design | Yes | Yes |
| Alert for scam e-mails (Gmail connected in Integrations) | Yes, checked every 15 minutes or so | Yes |
| Check a message, link or screenshot with Share | Yes | Yes |
| Reads each new SMS by itself | No | Yes |
| Install from the phone's browser | Yes | Can be blocked in India, see below |

Both have the same app ID, so one replaces the other and your settings stay.

## Why two

Google Play Protect in India can block apps from a browser, chat or file manager if they ask for SMS access, because bank trojans do the same. No change in the code removes that. It does not look at how good the app is. This app is published only on GitHub, so FraudShield.apk is the download for everyone. Anyone who wants the SMS edition downloads it from the same release and installs it by USB.

Do not tell users to turn Play Protect off. That is what scammers ask for.

## Install on a Redmi 13C

**FraudShield.apk, on the phone**

1. If an older FraudShield is installed, remove it first.
2. Open the APK. If Android asks, allow this browser to install apps.
3. Open FraudShield, sign in, go to Integrations and tap **Turn on protection**.

**FraudShield-SMS.apk, with a computer and a USB cable**

1. Phone: Settings, About phone, tap **OS version** (or MIUI version) seven times.
2. Settings, Additional settings, Developer options: turn on **USB debugging** and **Install via USB**. Xiaomi asks you to sign in to a Mi account with a SIM in the phone.
3. Computer: install Android platform tools. On Windows: `winget install Google.PlatformTools`, then open a new terminal.
4. Connect the cable and allow the computer on the phone.
5. `adb devices` must show your phone. Then `adb install -r FraudShield-SMS.apk` and confirm on the phone.
6. Open the app, sign in, Integrations, **Turn on protection**, allow SMS and notifications.
7. Turn off USB debugging again.

**Both, so that Xiaomi does not stop the alerts**

- Tap **Open Autostart** in the app and turn it on for FraudShield.
- Settings, Apps, FraudShield, Battery saver: **No restrictions**.
- Tap **Send a test alert**.

## If it does not install

| Message | Reason | What to do |
|---|---|---|
| App not installed, package appears to be invalid | The APK has no signature (all releases up to android-v1.0.4) or the download is incomplete | Use a release from android-v2.0 on |
| App not installed, conflicts with an existing package | An app with another signing key is installed | Remove the old one first |
| Blocked by Play Protect | The SMS edition came from a browser | Use USB, or FraudShield.apk |
| INSTALL_FAILED_USER_RESTRICTED | "Install via USB" is off | Turn it on, see above |

## Make your signing key

Once only. **Keep the file and its password safe, and never commit them.** Without them you cannot publish an update that installs over the old app. Needs a JDK and the GitHub CLI (`gh auth login`). Run this outside the repository folder.

```
keytool -genkeypair -keystore fraudshield.jks -alias fraudshield -keyalg RSA -keysize 4096 -validity 10950
```

PowerShell:

```
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\fraudshield.jks")) | gh secret set ANDROID_KEYSTORE_B64 -R deepmaha2006/fraudshield
gh secret set ANDROID_KEYSTORE_PASSWORD -R deepmaha2006/fraudshield
gh secret set ANDROID_KEY_PASSWORD -R deepmaha2006/fraudshield
gh secret set ANDROID_KEY_ALIAS -b fraudshield -R deepmaha2006/fraudshield
```

`gh` asks for the two passwords. Type the same one twice.

## Release

Raise `versionCode` and `versionName` in `app/build.gradle.kts`, then:

```
git tag android-v2.0
git push origin android-v2.0
```

The workflow builds both editions, checks the signatures and publishes them. It stops with a clear error if a secret is missing, so an unsigned APK cannot be published again.

## Privacy

- New SMS are sent over HTTPS to the user's own FraudShield account and saved in its detections. Old messages are never read.
- Messages that are only an OTP stay on the phone. In other messages the OTP digits are hidden first.
- The phone holds a token that can only send SMS and ask for alerts. Remove a phone in Integrations and its token stops working.
- Links to other sites open in the browser. The app itself shows only `server_url` from `strings.xml`.

## How it works

| File | Job |
|---|---|
| `MainActivity.java` | Shows the site, permissions, sharing, saving, printing |
| `assets/bridge.js` | Adds "This phone" to the Integrations page and pairs without a code |
| `AlertJob.java` | The 15-minute check, and sending an SMS |
| `sms/SmsReceiver.java` | Receives new SMS (SMS edition only) |
| `Site.java` | Which pages are ours, and the OTP rules. Has unit tests |
| `Alerts.java`, `Api.java`, `Store.java`, `SplashView.java` | Notifications, server calls, storage, opening animation |

Local build: `./gradlew assembleEasyDebug` or `assembleSmsDebug`.
