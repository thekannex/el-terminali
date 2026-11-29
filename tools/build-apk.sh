#!/usr/bin/env bash
# İmzalı APK üretir: release/el-terminali-v<sürüm>.apk
# Gerekenler: JDK 17 (Adoptium), Android SDK, keystore.properties + keystore/el-terminali.jks
set -euo pipefail
cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME_17:-/c/Program Files/Eclipse Adoptium/jdk-17.0.20.101-hotspot}"
export PATH="$JAVA_HOME/bin:$PATH"
# Türkçe sistem dilinde Gradle/Java "i/İ" dönüşümünde hata verir; İngilizce yerel ayarla çalıştır
export GRADLE_OPTS="-Duser.language=en -Duser.country=US -Dfile.encoding=UTF-8"
VERSION=$(node -p "require('./package.json').version")

if [ ! -f keystore.properties ]; then
  echo "keystore.properties yok: imzalı APK üretilemez" >&2
  exit 1
fi

npx cap sync android
(cd android && ./gradlew assembleRelease --no-daemon -q)

mkdir -p release
cp android/app/build/outputs/apk/release/app-release.apk "release/el-terminali-v$VERSION.apk"
echo "Hazır: release/el-terminali-v$VERSION.apk"
