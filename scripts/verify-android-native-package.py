"""Inspect the actual release AAB before submitting the next Android build.

Usage: python scripts/verify-android-native-package.py release.aab --bundletool /path/to/bundletool.jar
Requires Java and Google's bundletool; no Python third-party dependencies.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

ANDROID = "{http://schemas.android.com/apk/res/android}"
ARCHITECTURES = {"armeabi-v7a": (1, 40), "arm64-v8a": (2, 183), "x86": (1, 3), "x86_64": (2, 62)}
LIBRARIES = ("libreactnative.so", "libhermes.so", "libc++_shared.so")


def inspect_bundle(bundle, config, manifest, hermes_library="libhermes.so"):
    errors = []
    # BundleConfig is proto3: a missing enabled scalar serialises the default false.
    native_config = config.get("optimizations", {}).get("uncompressNativeLibraries", {})
    if native_config.get("enabled", False) is not False:
        errors.append("Bundle must disable uncompressNativeLibraries (native-library extraction repair).")
    root = ET.fromstring(manifest)
    application = root.find("application")
    if root.get("package") != "info.siza.communityevents.app":
        errors.append("Unexpected Android package identity.")
    if application is None or application.get(ANDROID + "extractNativeLibs") != "true":
        errors.append("Merged bundle manifest must enable android:extractNativeLibs.")
    with zipfile.ZipFile(bundle) as archive:
        for abi, (elf_class, machine) in ARCHITECTURES.items():
            for library in ("libreactnative.so", hermes_library, "libc++_shared.so"):
                name = f"base/lib/{abi}/{library}"
                try:
                    with archive.open(name) as stream:
                        header = stream.read(20)
                except KeyError:
                    errors.append(f"Missing required native library: {name}")
                    continue
                if (len(header) < 20 or header[:4] != b"\x7fELF" or header[4] != elf_class
                        or header[5] != 1 or int.from_bytes(header[18:20], "little") != machine):
                    errors.append(f"Invalid or wrong-architecture ELF library: {name}")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--bundletool", type=Path, required=True)
    parser.add_argument("--hermes-library", choices=["libhermes.so", "libhermesvm.so"], default="libhermes.so", help="Choose the engine library expected by the installed React Native version.")
    args = parser.parse_args()

    def dump(kind, *extra):
        result = subprocess.run(
            ["java", "-jar", str(args.bundletool), "dump", kind, f"--bundle={args.bundle}", *extra],
            check=True, capture_output=True, text=True, encoding="utf-8", timeout=120,
        )
        return result.stdout

    try:
        config = json.loads(dump("config"))
        # Capture the manifest instead of logging it: Maps credentials may be embedded.
        manifest = dump("manifest", "--module=base")
        errors = inspect_bundle(args.bundle, config, manifest, args.hermes_library)
    except (OSError, ValueError, ET.ParseError, zipfile.BadZipFile, subprocess.SubprocessError):
        print("FAIL: package inspection could not complete; check the AAB, bundletool and Java paths.", file=sys.stderr)
        return 1
    if errors:
        for error in errors:
            print(f"FAIL: {error}", file=sys.stderr)
        return 1
    print("PASS: correct app identity, extracted native-library packaging and React Native/Hermes/C++ ELF files for all four ABIs.")
    print("Package checks do not replace testing a complete Play installation and an upgrade from build 110.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
