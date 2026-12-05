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
    def inspect(self, *, missing=None, wrong_abi=None, uncompressed=False, manifest=MANIFEST):
        with tempfile.TemporaryDirectory() as directory:
            bundle = Path(directory) / "fixture.aab"
            with zipfile.ZipFile(bundle, "w") as archive:
                for abi, (elf_class, machine) in audit.ARCHITECTURES.items():
                    for library in audit.LIBRARIES:
                        name = f"base/lib/{abi}/{library}"
                        if name == missing:
                            continue
                        header = bytearray(20)
                        header[:4] = b"\x7fELF"
                        header[4], header[5] = elf_class, 1
                        header[18:20] = (3 if name == wrong_abi else machine).to_bytes(2, "little")
                        archive.writestr(name, header)
            config = {"optimizations": {"uncompressNativeLibraries": {"enabled": uncompressed}}}
            return audit.inspect_bundle(bundle, config, manifest)

    def test_complete_extracted_package_passes(self):
        self.assertEqual(self.inspect(), [])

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
