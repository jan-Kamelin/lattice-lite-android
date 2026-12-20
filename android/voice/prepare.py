"""Fetch pinned voice dependencies at build time. Keep weights out of git."""
from pathlib import Path
import hashlib
import os
import subprocess
import tarfile
import zipfile

cache = Path(os.environ.get("VOICE_CACHE", "build/voice"))
cache.mkdir(parents=True, exist_ok=True)
libs = Path("build/apk/lib/arm64-v8a")
libs.mkdir(parents=True, exist_ok=True)
release = "https://github.com/k2-fsa/sherpa-onnx/releases/download/"


def fetch(url, digest):
    path = cache / url.split("/")[-1]
    if not path.exists():
        subprocess.run(["curl", "--retry", "3", "-fsSL", url, "-o", str(path) + ".part"], check=True)
        Path(str(path) + ".part").replace(path)
    checksum = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1048576), b""):
            checksum.update(block)
    if checksum.hexdigest() != digest:
        raise ValueError(f"Checksum mismatch for {path}. Remove it and retry.")
    return path


fetch("https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/v1.12.36/sherpa-onnx/c-api/c-api.h",
      "437b1279047877167d8fadc74a60d47f3df514d703fdac1c1b6851da9bc2fdb4")
runtime = fetch(release + "v1.12.36/sherpa-onnx-v1.12.36-android.tar.bz2",
                "c8a03a8947406558063e302f5d763f0a7d101ec88d436cc678840590460740ab")
asr = fetch(release + "asr-models/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06.tar.bz2",
            "c8676e5ff9ac2a85296e53ee0fd4d5fb1db6770e7a7647166eeafe349ade6834")
tts = fetch(release + "tts-models/vits-piper-en_US-ljspeech-medium-int8.tar.bz2",
            "24dc3bd77dd48c291e52c297878d3437c9492f245d823d7f6a06c4bbb67f4b6b")

required = {"libonnxruntime.so", "libsherpa-onnx-c-api.so"}
with tarfile.open(runtime, "r|bz2") as archive:
    for member in archive:
        name = Path(member.name)
        if name.parent == Path("jniLibs/arm64-v8a") and name.name in required:
            (libs / name.name).write_bytes(archive.extractfile(member).read())
            required.remove(name.name)
            if not required:
                break
if required:
    raise ValueError(f"Missing native libraries: {required}")

# Stable ordering and timestamps, and only the English models used by speech.cpp.
recognizer = {
    "encoder.onnx": "encoder.onnx",
    "decoder.onnx": "decoder.onnx",
    "joiner.onnx": "joiner.onnx",
    "tokens.txt": "asr.txt",
}
with zipfile.ZipFile("build/apk/assets/voice.zip", "w") as pack:
    for path in [asr, tts]:
        with tarfile.open(path, "r|bz2") as archive:
            for member in archive:
                if not member.isfile():
                    continue
                name = member.name.split("/", 1)[1]
                if path == asr:
                    name = recognizer.get(name)
                elif name == "en_US-ljspeech-medium.onnx":
                    name = "model.onnx"
                elif name not in ("model.onnx", "tokens.txt") and not name.startswith("espeak-ng-data/"):
                    continue
                if name and name.endswith("_dict") and name != "espeak-ng-data/en_dict":
                    continue
                if name:
                    pack.writestr(zipfile.ZipInfo(name), archive.extractfile(member).read(),
                                  compress_type=zipfile.ZIP_DEFLATED)
    assert set(recognizer.values()) | {"tokens.txt", "model.onnx", "espeak-ng-data/phontab"} <= set(pack.namelist())
