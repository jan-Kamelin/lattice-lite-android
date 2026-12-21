#!/usr/bin/env bash
# Run from android/. Only the decoder is linked, under the BSD license.
set -euo pipefail
version=1.5.7
mkdir -p build/wiki
cd build/wiki
if [ ! -e zstd.tar.gz ]; then
  curl --retry 3 -fLsS "https://codeload.github.com/facebook/zstd/tar.gz/refs/tags/v$version" -o zstd.tar.gz.part
  mv zstd.tar.gz.part zstd.tar.gz
fi
echo '37d7284556b20954e56e1ca85b80226768902e2edabd3b649e9e72c0c9012ee3  zstd.tar.gz' | sha256sum --check
tar -xzf zstd.tar.gz
(cd "zstd-$version/build/single_file_libs" && ./create_single_file_decoder.sh)
source="zstd-$version/build/single_file_libs/zstddeclib.c"
if [ "${1:-}" = host ]; then
  cc -shared -fPIC -O2 -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux" -I"zstd-$version/lib" \
    "$source" ../../native/wiki.c -o libwiki.so
else
  bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
  "$bin/aarch64-linux-android28-clang" -shared -fPIC -O2 -I"zstd-$version/lib" \
    -Wl,-z,max-page-size=16384 -Wl,--no-undefined "$source" ../../native/wiki.c -o ../apk/lib/arm64-v8a/libwiki.so
  "$bin/llvm-strip" --strip-unneeded ../apk/lib/arm64-v8a/libwiki.so
fi
if [ ! -e jsoup.jar ]; then
  curl --retry 3 -fsSL https://repo.maven.apache.org/maven2/org/jsoup/jsoup/1.21.2/jsoup-1.21.2.jar -o jsoup.jar.part
  mv jsoup.jar.part jsoup.jar
fi
echo 'f05496e255734759f0d4b5632da7b24f81313147c78c69e90ad045d096191344  jsoup.jar' | sha256sum --check
# Use only the Java 8 classes on Android.
python3 - <<'PY'
import zipfile
with zipfile.ZipFile('jsoup.jar') as src, zipfile.ZipFile('parser.jar', 'w') as dest:
    for key in src.namelist():
        if key.startswith('org/') and key.endswith('.class'):
            dest.writestr(key, src.read(key))
PY
