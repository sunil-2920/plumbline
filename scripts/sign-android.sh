#!/bin/sh
# Makes the signed Android files. Run it yourself: it asks for your key's password and saves it nowhere.
#   npm run sign:android
# The key lives outside this project, because the project is public. Back it up, with its password.
set -e
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
KEY="${EVERFORM_KEY:-$HOME/everform-upload.jks}"
OUT=store/out
TOOLS="$ANDROID_HOME/build-tools/37.0.0"
if [ ! -f "$KEY" ]; then
  echo "Creating your upload key at $KEY. Choose a strong password and keep it safe."
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEY" -alias upload -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Everform"
fi
printf "Password for your upload key: "
stty -echo 2>/dev/null || true
read -r EVERFORM_PASS
stty echo 2>/dev/null || true
echo
export EVERFORM_PASS
"$JAVA_HOME/bin/keytool" -list -keystore "$KEY" -alias upload -storepass:env EVERFORM_PASS > /dev/null || { echo "That password did not open the key."; exit 1; }
npm run phone
(cd android && ./gradlew --console=plain -q assembleRelease bundleRelease)
mkdir -p "$OUT"
cp android/app/build/outputs/bundle/release/app-release.aab "$OUT/everform.aab"
echo "Signing the Google Play file."
"$JAVA_HOME/bin/jarsigner" -keystore "$KEY" -storepass:env EVERFORM_PASS -digestalg SHA-256 -sigalg SHA256withRSA "$OUT/everform.aab" upload > /dev/null
echo "Signing the APK."
"$TOOLS/zipalign" -f -P 16 4 android/app/build/outputs/apk/release/app-release-unsigned.apk "$OUT/everform.apk"
"$TOOLS/apksigner" sign --ks "$KEY" --ks-key-alias upload --ks-pass env:EVERFORM_PASS "$OUT/everform.apk"
rm -f "$OUT/everform.apk.idsig"
echo "Done: $OUT/everform.aab for Google Play, $OUT/everform.apk to install directly."
