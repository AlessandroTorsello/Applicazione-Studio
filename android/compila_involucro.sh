#!/bin/sh
# Ricompila l'involucro Android (android/base) da android/src e android/progetto.
# Dalla 5.2.0 l'involucro usa Google Play Services per l'accesso a Drive: serve Gradle (8.13 o più) e l'Android SDK
# (piattaforma 35, build-tools 35), con ANDROID_HOME impostata. Gradle scarica le librerie da dl.google.com e Maven Central.
# Ne esce un APK senza app web: da lì si prendono manifest, dex, risorse e i file META-INF/services, che finiscono in
# android/base. L'app web, i ritagli, il numero di versione e la firma li aggiunge build_apk.py.
set -e
cd "$(dirname "$0")"
GRADLE=${GRADLE:-gradle}
( cd progetto && $GRADLE --no-daemon -q assembleRelease )
APK=progetto/build/outputs/apk/release/involucro-release-unsigned.apk
rm -rf base && mkdir base
unzip -q -o "$APK" 'AndroidManifest.xml' 'classes*.dex' 'resources.arsc' 'res/*' 'META-INF/services/*' -d base
echo "android/base aggiornato da $APK"
