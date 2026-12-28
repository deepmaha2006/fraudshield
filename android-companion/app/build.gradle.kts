plugins {
    id("com.android.application")
}

// The app uses only what Android itself offers: no libraries, so the APK is small and quick to install.
android {
    namespace = "com.fraudshield.companion"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.fraudshield.companion"
        minSdk = 26 // Android 8
        targetSdk = 34
        // Raise versionCode for every release: Android refuses to install an older number over a newer one.
        versionCode = 20
        versionName = "2.0"
    }

    // easy: no SMS permission. Installs from the website.
    // sms:  reads each new SMS. In India, Play Protect can block this one when it comes from a browser: install it by USB.
    flavorDimensions += "edition"
    productFlavors {
        create("easy") { dimension = "edition" }
        create("sms") { dimension = "edition" }
    }

    // CI passes an absolute path. A relative one would be looked up inside app/, which is how the
    // releases up to android-v1.0.4 came out unsigned, and Android refuses to install unsigned apps.
    val keyFile = System.getenv("KEYSTORE_PATH")?.let { file(it) }
    if (keyFile != null) {
        require(keyFile.isFile) { "KEYSTORE_PATH is set, but there is no file at $keyFile" }
        signingConfigs {
            create("release") {
                storeFile = keyFile
                storePassword = System.getenv("KEYSTORE_PASSWORD")
                keyAlias = System.getenv("KEY_ALIAS")
                keyPassword = System.getenv("KEY_PASSWORD")
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keyFile != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
