#!/usr/bin/env bash
# Run from browser-test with JDK 17+ and Android SDK platform/build-tools 35.
set -euo pipefail
BT="${ANDROID_HOME:?}/build-tools/35.0.0"
JAR="$ANDROID_HOME/platforms/android-35/android.jar"
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT"/{classes,dex,assets}
cp assets/probe.js "$OUT/assets"
python3 - "$OUT" <<'PY'
from pathlib import Path
import sys
p = Path(sys.argv[1]) / 'assets/demo.html'
p.write_text(Path('assets/demo.html').read_text().replace('VIDEO_DATA',Path('clock.b64').read_text().strip()))
PY
"$BT/aapt2" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2" link -I "$JAR" -A "$OUT/assets" --manifest AndroidManifest.xml -o "$OUT/base.apk" "$OUT/res.zip"
javac -encoding UTF-8 --release 8 -classpath "$JAR" -d "$OUT/classes" src/*.java
jar cf "$OUT/classes.jar" -C "$OUT/classes" .
"$BT/d8" --lib "$JAR" --min-api 26 --output "$OUT/dex" "$OUT/classes.jar"
(cd "$OUT/dex" && zip -q -0 ../base.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
keytool -genkeypair -keystore "$OUT/test.p12" -storepass android -keypass android -alias test -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Cayxana Browser Test'
"$BT/apksigner" sign --ks "$OUT/test.p12" --ks-pass pass:android --out Cayxana_Sinaq.apk "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose Cayxana_Sinaq.apk
"$BT/aapt2" dump badging Cayxana_Sinaq.apk
sha256sum Cayxana_Sinaq.apk
