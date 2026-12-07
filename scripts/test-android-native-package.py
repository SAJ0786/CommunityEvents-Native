import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("package_audit", Path(__file__).with_name("verify-android-native-package.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
MANIFEST = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="info.siza.communityevents.app"><application android:extractNativeLibs="true"/></manifest>'


class NativePackageAuditTests(unittest.TestCase):
    def inspect(self, *, missing=None, wrong_abi=None, uncompressed=False, manifest=MANIFEST, hermes_library="libhermes.so", omit_default=False):
        with tempfile.TemporaryDirectory() as directory:
            bundle = Path(directory) / "fixture.aab"
            with zipfile.ZipFile(bundle, "w") as archive:
                for abi, (elf_class, machine) in audit.ARCHITECTURES.items():
                    for library in ("libreactnative.so", hermes_library, "libc++_shared.so"):
                        name = f"base/lib/{abi}/{library}"
                        if name == missing:
                            continue
                        header = bytearray(20)
                        header[:4] = b"\x7fELF"
                        header[4], header[5] = elf_class, 1
                        header[18:20] = (3 if name == wrong_abi else machine).to_bytes(2, "little")
                        archive.writestr(name, header)
            config = {"optimizations": {"uncompressNativeLibraries": {"enabled": uncompressed}}}
            if omit_default:
                config["optimizations"]["uncompressNativeLibraries"].pop("enabled")
            return audit.inspect_bundle(bundle, config, manifest, hermes_library)

    def test_complete_extracted_package_passes(self):
        self.assertEqual(self.inspect(), [])

    def test_proto3_omitted_false_and_hermes_v1_package_pass(self):
        self.assertEqual(self.inspect(hermes_library="libhermesvm.so", omit_default=True), [])

    def test_old_direct_apk_packaging_is_rejected(self):
        self.assertTrue(any("uncompressNativeLibraries" in error for error in self.inspect(uncompressed=True)))

    def test_manifest_must_match_bundle_configuration(self):
        self.assertTrue(any("extractNativeLibs" in error for error in self.inspect(manifest=MANIFEST.replace('="true"', '="false"'))))

    def test_native_library_must_exist_for_each_abi(self):
        self.assertTrue(any("Missing" in error for error in self.inspect(missing="base/lib/arm64-v8a/libreactnative.so")))

    def test_library_must_match_its_abi(self):
        self.assertTrue(any("wrong-architecture" in error for error in self.inspect(wrong_abi="base/lib/arm64-v8a/libreactnative.so")))


if __name__ == "__main__":
    unittest.main()
