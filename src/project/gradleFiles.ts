import { ProjectConfig, ProjectFile } from './types';

export function buildGradleFiles(config: ProjectConfig): ProjectFile[] {
  return [
    {
      path: 'gradlew',
      name: 'gradlew',
      language: 'properties',
      category: 'gradle',
      summary: 'POSIX wrapper launcher that invokes the pinned Gradle wrapper JAR.',
      content: [
        '#!/bin/sh',
        'set -eu',
        'APP_HOME=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)',
        'if [ -n "${JAVA_HOME:-}" ]; then',
        '  JAVA_EXE="$JAVA_HOME/bin/java"',
        'else',
        '  JAVA_EXE=java',
        'fi',
        'if ! command -v "$JAVA_EXE" >/dev/null 2>&1; then',
        '  echo "ERROR: Java was not found. Set JAVA_HOME or add java to PATH." >&2',
        '  exit 1',
        'fi',
        'exec "$JAVA_EXE" -Dorg.gradle.appname=gradlew -classpath "$APP_HOME/gradle/wrapper/gradle-wrapper.jar" org.gradle.wrapper.GradleWrapperMain "$@"',
        '',
      ].join('\n'),
    },
    {
      path: 'gradlew.bat',
      name: 'gradlew.bat',
      language: 'properties',
      category: 'gradle',
      summary: 'Windows wrapper launcher that invokes the pinned Gradle wrapper JAR.',
      content: [
        '@echo off',
        'setlocal',
        'set "APP_HOME=%~dp0"',
        'if defined JAVA_HOME (',
        '  set "JAVA_EXE=%JAVA_HOME%\\bin\\java.exe"',
        ') else (',
        '  set "JAVA_EXE=java.exe"',
        ')',
        '"%JAVA_EXE%" -Dorg.gradle.appname=gradlew -classpath "%APP_HOME%gradle\\wrapper\\gradle-wrapper.jar" org.gradle.wrapper.GradleWrapperMain %*',
        'exit /b %ERRORLEVEL%',
        '',
      ].join('\r\n'),
    },
    {
      path: 'gradle/wrapper/gradle-wrapper.jar',
      name: 'gradle-wrapper.jar',
      language: 'properties',
      category: 'gradle',
      summary: 'Official Gradle wrapper bootstrap JAR.',
      content: '',
      binary: true,
    },
    {
      path: 'settings.gradle.kts',
      name: 'settings.gradle.kts',
      language: 'kotlin',
      category: 'gradle',
      summary: 'Gradle settings configuring Mozilla Maven repository for GeckoView, Google Maven, and Maven Central.',
      content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        maven {
            name = "Mozilla Maven"
            url = uri("https://maven.mozilla.org/maven2/")
        }
    }
}

rootProject.name = "CodeGecko"
include(":app")
`,
    },
    {
      path: 'gradle/libs.versions.toml',
      name: 'libs.versions.toml',
      language: 'toml',
      category: 'gradle',
      summary: 'Gradle Version Catalog pinning AGP 8.8.2, Kotlin 2.1.10, GeckoView, Credential Manager 1.5.0, Google ID 1.2.1, Coroutines, OkHttp, and Material 3.',
      content: `[versions]
agp = "8.8.2"
kotlin = "2.1.10"
coroutines = "1.10.1"
geckoview = "${config.geckoViewVersion}"
coreKtx = "1.15.0"
appcompat = "1.7.0"
material = "1.12.0"
activity = "1.10.1"
constraintlayout = "2.2.1"
drawerlayout = "1.2.0"
lifecycle = "2.8.7"
okhttp = "4.12.0"
credentials = "1.5.0"
googleid = "1.2.1"

[libraries]
geckoview = { group = "org.mozilla.geckoview", name = "geckoview", version.ref = "geckoview" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-appcompat = { group = "androidx.appcompat", name = "appcompat", version.ref = "appcompat" }
material = { group = "com.google.android.material", name = "material", version.ref = "material" }
androidx-activity-ktx = { group = "androidx.activity", name = "activity-ktx", version.ref = "activity" }
androidx-constraintlayout = { group = "androidx.constraintlayout", name = "constraintlayout", version.ref = "constraintlayout" }
androidx-drawerlayout = { group = "androidx.drawerlayout", name = "drawerlayout", version.ref = "drawerlayout" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
okhttp = { group = "com.squareup.okhttp3", name = "okhttp", version.ref = "okhttp" }
androidx-credentials = { group = "androidx.credentials", name = "credentials", version.ref = "credentials" }
androidx-credentials-play-services-auth = { group = "androidx.credentials", name = "credentials-play-services-auth", version.ref = "credentials" }
googleid = { group = "com.google.android.libraries.identity.googleid", name = "googleid", version.ref = "googleid" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
`,
    },
    {
      path: 'gradle/wrapper/gradle-wrapper.properties',
      name: 'gradle-wrapper.properties',
      language: 'properties',
      category: 'gradle',
      summary: 'Gradle Wrapper pinned to Gradle 8.11.1 for AGP 8.8.2 and Temurin JDK 17 CI compatibility.',
      content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.11.1-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
    },
    {
      path: 'gradle.properties',
      name: 'gradle.properties',
      language: 'properties',
      category: 'gradle',
      summary: 'JVM heap tuning, AndroidX flags, and non-transitive R classes.',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
org.gradle.parallel=true
org.gradle.caching=true
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'build.gradle.kts',
      name: 'build.gradle.kts (root)',
      language: 'kotlin',
      category: 'gradle',
      summary: 'Root project build script declaring Android Application and Kotlin plugins.',
      content: `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
}
`,
    },
    {
      path: 'app/build.gradle.kts',
      name: 'app/build.gradle.kts',
      language: 'kotlin',
      category: 'gradle',
      summary: 'App module configuration with compileSdk 35, Java 17, ViewBinding, GeckoView, and GitHub Releases BuildConfig fields.',
      content: `import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
}

android {
    namespace = "${config.packageName}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${config.packageName}"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "${config.versionName}"

        buildConfigField("String", "GITHUB_OWNER", "\\"${config.githubOwner}\\"")
        buildConfigField("String", "GITHUB_REPO", "\\"${config.githubRepo}\\"")
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\\"${config.googleWebClientId}\\"")

        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a", "x86_64")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("debug")
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        viewBinding = true
        buildConfig = true
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true
        }
        resources {
            excludes += setOf("/META-INF/{AL2.0,LGPL2.1}")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(libs.geckoview)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.material)
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.constraintlayout)
    implementation(libs.androidx.drawerlayout)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.okhttp)
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play.services.auth)
    implementation(libs.googleid)
}
`,
    },
    {
      path: 'app/proguard-rules.pro',
      name: 'proguard-rules.pro',
      language: 'properties',
      category: 'gradle',
      summary: 'ProGuard / R8 keep rules preserving GeckoView JNI bindings and OkHttp classes.',
      content: `# Preserve Mozilla GeckoView JNI annotations and callbacks
-keep class org.mozilla.gecko.** { *; }
-keep class org.mozilla.geckoview.** { *; }
-dontwarn org.mozilla.gecko.**
-dontwarn org.mozilla.geckoview.**

# OkHttp
-dontwarn okhttp3.**
-dontwarn okio.**
-keepnames class okhttp3.internal.publicsuffix.PublicSuffixDatabase
`,
    },
  ];
}
