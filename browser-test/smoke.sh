#!/usr/bin/env bash
# Use only the packaged clip. Never navigate to a third-party site in CI.
set -eu
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
if ! test -r /dev/kvm || ! test -w /dev/kvm; then
  echo 'No acceleration available on this runner, device test skipped.'
  exit 0
fi
IMG='system-images;android-33;google_apis;x86_64'
sdkmanager "emulator" "platform-tools" "$IMG" > /tmp/sdk-trial.log
echo no | avdmanager create avd -f -n trial -k "$IMG" -d pixel_4
adb start-server
emulator -avd trial -no-window -no-boot-anim -no-audio -no-snapshot -gpu swiftshader_indirect -camera-back none -camera-front none >/tmp/avd-trial.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in $(seq 1 60); do
  if ! kill -0 "$pid"; then tail /tmp/avd-trial.log; exit 1; fi
  if [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; then break; fi
  sleep 2
done
adb shell input keyevent 82
adb install Cayxana_Sinaq.apk
adb shell am start -W -n az.cayxana.browsertrial2/.BrowserActivity
mkdir -p screenshots
python3 - <<'PY'
import subprocess as sp, time, re, xml.etree.ElementTree as ET
def shell(*args):
    return sp.check_output(['adb','shell',*args]).decode().strip()
def snap(n):
    with open('screenshots/'+n+'.png','wb') as f:sp.run(['adb','exec-out','screencap','-p'],stdout=f,check=True)
def wait_for(text,tap=False):
    for i in range(6):
        time.sleep(1)
        shell('uiautomator','dump','/sdcard/browser.xml')
        xml=ET.fromstring(shell('cat','/sdcard/browser.xml'))
        labels=[node.get('text','') for node in xml.iter('node')]
        print([s for s in labels if s])
        for item in xml.iter('node'):
            if text not in item.get('text',''):continue
            if tap:
                a,b,c,d=map(int,re.findall(r'\d+',item.get('bounds')))
                shell('input','tap',str((a+c)//2),str((b+d)//2))
            return
    snap('error')
    raise Exception('No '+text)
wait_for('Kino brauzeri')
snap('home')
wait_for('Sınaq videosu', True)
wait_for('Video dayanıb')
snap('player')
wait_for('+5 san', True)
wait_for('00:05')
snap('seek')
print('Smoke test passed')
PY
