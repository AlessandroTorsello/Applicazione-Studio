#!/bin/sh
# Ricompila android/base/classes.dex da android/src (involucro WebView di Summum Studium).
# Su Ubuntu: apt install android-sdk-platform-23 dalvik-exchange
# javac compila contro android.jar (API 23: serve per requestPermissions); dalvik-exchange (dx) produce il dex.
set -e
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
OUT=$(mktemp -d)
javac -source 8 -target 8 -bootclasspath "$JAR" -Xlint:-options -d "$OUT" src/app/circuiti/studio/*.java
dalvik-exchange --dex --min-sdk-version=21 --output=base/classes.dex "$OUT"
rm -rf "$OUT"
echo "base/classes.dex aggiornato"
