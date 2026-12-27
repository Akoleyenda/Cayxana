#!/usr/bin/env bash
# Run from browser-test with JDK 17+ and Android SDK platform/build-tools 35.
set -euo pipefail
BT="${ANDROID_HOME:?}/build-tools/35.0.0"
JAR="$ANDROID_HOME/platforms/android-35/android.jar"
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
mkdir -p build/trialAssets
cp assets/*.js build/trialAssets/
python3 - <<'PYTHON'
from pathlib import Path
Path('build/trialAssets/demo.html').write_text(Path('assets/demo.html').read_text().replace('VIDEO_DATA',Path('clock.b64').read_text().strip()))
PYTHON
python3 prepare.py
python3 layout_test.py
export JAVA_HOME="${JAVA_HOME_17_X64:-$JAVA_HOME}"
bash ../mobile/android/gradlew -p "$PWD" assembleRelease --no-daemon
cp build/outputs/apk/release/*-unsigned.apk "$OUT/aligned.apk"
keytool -genkeypair -keystore "$OUT/test.p12" -storepass android -keypass android -alias test -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Cayxana Browser Test'
"$BT/apksigner" sign --ks "$OUT/test.p12" --ks-pass pass:android --out Cayxana_Sinaq.apk "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose Cayxana_Sinaq.apk
"$BT/aapt2" dump badging Cayxana_Sinaq.apk
sha256sum Cayxana_Sinaq.apk
