# Smailert for Android

One app: the live Smailert site with the same design and animations, plus what a browser cannot do. It reads new SMS, warns about dangerous Gmail in the background, and checks whatever you share with it.

Published only on [GitHub Releases](https://github.com/deepmaha2006/smailert/releases/latest).

## Install

1. If an app with an older signature is installed, remove it first.
2. Open **Smailert.apk** and allow your browser to install apps, if Android asks.
3. Open the app, sign in, and tap **Connect**. Under **This phone** you have two separate switches:
   - **SMS**: only new ones, or also the last 7 or 30 days
   - **E-mail warnings**: for the Gmail that is connected on the same page
4. On Redmi, Xiaomi and Poco: tap **Autostart** and turn it on. Then Settings, Apps, Smailert, Battery saver: **No restrictions**, and turn **Pause app activity if unused** off. If it stays on, Android takes the SMS permission away after some weeks without opening the app.
5. Tap **Test alert**.

## "App was denied access" when you allow SMS

This comes from Android, not from Smailert. Android locks SMS access for every app that was not installed from an app store. Only the owner of the phone can lift it. Google describes it under [restricted settings](https://support.google.com/android/answer/12623953).

1. Switch on **SMS** in the app once, so that Android refuses it. The option can be missing before that.
2. Open the app info: Settings, Apps, Manage apps, Smailert.
3. Tap the three dots at the top right, then **Allow restricted settings**, and confirm with your PIN.
4. Go back to the app and switch on **SMS** again. Now choose **Allow**.

On many Xiaomi phones the three dots on Xiaomi's own page only show *App info* and *Share*. So on Xiaomi, Redmi and Poco the button **Open settings** in the app goes to Android's page, which has the entry. **Open the other page** goes to the one of the maker. Leave **Service SMS** under *Other permissions* switched on.

If neither shows the option, install by USB. Android does not lock apps that come this way.

1. Settings, About phone: tap **OS version** seven times.
2. Settings, Additional settings, Developer options: turn on **USB debugging** and **Install via USB**.
3. On the computer (Windows): `winget install Google.PlatformTools`, then open a new terminal.
4. Remove the app from the phone, connect the cable, and run `adb install Smailert.apk`.
5. Turn USB debugging off again.

Only unlock apps whose maker you trust, and never because a caller asks you to.

## If it does not install

| Message | Reason | What to do |
|---|---|---|
| App not installed, package appears to be invalid | No signature (releases up to android-v1.0.4), or the download is incomplete | Use the latest release |
| App not installed, conflicts with an existing package | An app with another signing key is installed | Remove the old one first |
| Two apps, FraudShield and Smailert | Version 2.5 has a new app ID, so it does not replace the old app | Uninstall FraudShield |
| Blocked by Play Protect | In India, Play Protect can block apps from a browser that ask for SMS | Install by USB, as above |
| INSTALL_FAILED_USER_RESTRICTED | "Install via USB" is off | Turn it on |

## Make your signing key

Once only. **Keep the file and its password safe, and never commit them.** Without them you cannot publish an update that installs over the old app. Run this outside the repository folder.

```
keytool -genkeypair -keystore smailert.jks -alias smailert -keyalg RSA -keysize 4096 -validity 10950
```

PowerShell:

```
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\smailert.jks")) | gh secret set ANDROID_KEYSTORE_B64 -R deepmaha2006/smailert
gh secret set ANDROID_KEYSTORE_PASSWORD -R deepmaha2006/smailert
gh secret set ANDROID_KEY_PASSWORD -R deepmaha2006/smailert
gh secret set ANDROID_KEY_ALIAS -b smailert -R deepmaha2006/smailert
```

If the four secrets already exist, change nothing: a key keeps the alias it was made with.

## Release

Raise `versionCode` and `versionName` in `app/build.gradle.kts`, then:

```
git tag android-v1.0.0
git push origin android-v1.0.0
```

The workflow builds the APK, checks the signature and publishes it. It stops with a clear error if a secret is missing.

## Privacy

- Nothing is read until the user switches it on. Both switches work alone.
- SMS go over HTTPS to the user's own account and are saved in its detections. A message that is only an OTP stays on the phone. In other messages the OTP digits are hidden first.
- The phone keeps short keys of the messages it has sent, not their text.
- The phone holds a token that can only send SMS and ask for alerts. **Disconnect** in the app, or **Revoke** on the site, ends it.
- RCS chats (blue "chat" messages) and WhatsApp are not SMS. Android gives other apps no access to them. Use Share for those.

## How it works

| File | Job |
|---|---|
| `MainActivity.java` | Shows the site, permissions, the way to the settings, sharing, saving, printing |
| `assets/bridge.js` | "This phone" on the Integrations page, and connecting without a code |
| `SmsReceiver.java` | New SMS as they arrive |
| `AlertJob.java` | Sends SMS, looks through the inbox for older and unannounced ones, asks for new warnings every 15 minutes |
| `Site.java` | Which pages are ours, and the OTP rules. Has unit tests |
| `Alerts.java`, `Api.java`, `Store.java`, `SplashView.java` | Notifications, server calls, storage, opening animation |

Local build: `./gradlew assembleDebug`.
