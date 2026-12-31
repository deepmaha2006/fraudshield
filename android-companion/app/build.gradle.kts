plugins {
    id("com.android.application")
}

// The app uses only what Android itself offers: no libraries, so the APK is small and quick to install.
android {
    namespace = "com.smailert.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.smailert.app"
        minSdk = 26 // Android 8
        targetSdk = 34
        // Raise versionCode for every release: Android refuses to install an older number over a newer one.
        // The visible version starts at 1.0.0 for the launch. The number below may never go back: phones with test
        // version 2.5 (25) could not update otherwise.
        versionCode = 100
        versionName = "1.0.0"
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

    // Native Rust library: include only ABIs that have a built .so file.
    // If jniLibs/ is empty (no CI-built binaries yet) this block is harmless.
    sourceSets["main"].jniLibs.srcDirs("src/main/jniLibs")

    packaging {
        // Strip debug symbols to keep the APK small.
        jniLibs.keepDebugSymbols.add("**/libsmailert_android.so")
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
