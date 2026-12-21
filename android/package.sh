#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_JAR:?Path to API 35 android.jar}" "${BUILD_TOOLS:?Android build-tools 35 directory}" "${KEYSTORE:?Set KEYSTORE}" "${KEY_PASS:?Set KEY_PASS}"
export PATH="$BUILD_TOOLS:$PATH"
out=build/apk
mkdir -p "$out"/{classes,dex,lib/arm64-v8a}
npm --prefix .. run build
python3 - <<'PY'
from pathlib import Path
import shutil
folder = Path("build/apk/assets")
shutil.copytree("../dist", folder, dirs_exist_ok=True,
    ignore=shutil.ignore_patterns("*.wasm","browser-*.js"))
# Only ship current UI assets when rebuilding with different hashes.
for path in folder.rglob("*"):
    if path.is_file() and not (Path("../dist") / path.relative_to(folder)).exists():
        path.unlink()
for name in ["LICENSE-llama.cpp","Notice.txt","GemmaTerms.txt","../LICENSE-FreeLattice","../LICENSE"]:
    shutil.copy(name,folder)
shutil.copy("../dist/.vite/license.md",folder/"ThirdParty.md")
PY
export VOICE_CACHE="${VOICE_CACHE:-build/voice}"
python3 voice/prepare.py
wiki/decoder.sh
mkdir -p "$out/assets/wiki-notices"
cp wiki/LICENSE-* wiki/NOTICE.md "$out/assets/wiki-notices/"
mkdir -p "$out/assets/voice-notices"
cp voice/LICENSE-* voice/MODEL_CARD voice/NOTICE.md "$out/assets/voice-notices/"
toolchain="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
"$toolchain/aarch64-linux-android28-clang++" -std=c++17 -O2 -fPIC -shared -static-libstdc++ \
    -Wl,-z,max-page-size=16384 -Wl,--no-undefined -I"$VOICE_CACHE" native/speech.cpp \
    -L"$out/lib/arm64-v8a" -lsherpa-onnx-c-api -o "$out/lib/arm64-v8a/libvoice.so"
"$toolchain/llvm-strip" --strip-unneeded "$out/lib/arm64-v8a/libvoice.so"
aapt2 compile --dir res -o "$out/res.zip"
aapt2 link --java "$out" -0 zip -I "$ANDROID_JAR" --manifest AndroidManifest.xml -A "$out/assets" -o "$out/base.apk" "$out/res.zip"
javac --release 11 -cp "$ANDROID_JAR:build/wiki/parser.jar" -d "$out/classes" "$out/app/latticelite/R.java" src/app/latticelite/*.java
d8 --min-api 28 --lib "$ANDROID_JAR" --output "$out/dex" build/wiki/parser.jar "$out"/classes/app/latticelite/*.class
stripper="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip"
"$stripper" --strip-unneeded build/arm64/liblattice.so -o "$out/lib/arm64-v8a/liblattice.so"
(cd "$out" && zip -q -0 base.apk lib/arm64-v8a/*.so && zip -qj base.apk dex/classes.dex)
zipalign -P 16 -f 4 "$out/base.apk" "$out/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEY_PASS --out build/Lattice-Lite.apk "$out/aligned.apk"
apksigner verify --verbose build/Lattice-Lite.apk
zipalign -P 16 -c 4 build/Lattice-Lite.apk
aapt2 dump badging build/Lattice-Lite.apk
