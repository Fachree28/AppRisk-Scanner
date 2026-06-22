import pytest
from app.services.analyzer import FileAnalyzer
import tempfile
import os
import struct
import zipfile


def test_calculate_hash():
    with tempfile.NamedTemporaryFile(delete=False) as f:
        f.write(b"test content")
        f.flush()
        hash_val = FileAnalyzer.calculate_hash(f.name)
        assert len(hash_val) == 64
        assert hash_val == "6ae8a75555209fd6c44157c0aed8016e763ff435a19cf186f76863140143ff72"
        os.unlink(f.name)


def test_double_extension_detection():
    with tempfile.NamedTemporaryFile(suffix=".txt.exe", delete=False) as f:
        f.write(b"test")
        f.flush()
        score, findings = FileAnalyzer.analyze_file(f.name, "document.txt.exe")
        assert score > 20
        assert any("Double Extension" in f["title"] for f in findings)
        os.unlink(f.name)


def test_suspicious_string_detection():
    with tempfile.NamedTemporaryFile(delete=False) as f:
        f.write(b"this contains powershell command")
        f.flush()
        score, findings = FileAnalyzer.analyze_file(f.name, "script.bat")
        assert any("Suspicious Strings" in f["title"] for f in findings)
        os.unlink(f.name)


def test_clean_file():
    with tempfile.NamedTemporaryFile(suffix=".txt", delete=False) as f:
        f.write(b"This is a normal text file with no suspicious content")
        f.flush()
        score, findings = FileAnalyzer.analyze_file(f.name, "document.txt")
        assert score < 10
        os.unlink(f.name)


def test_source_indicator_affects_score():
    with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as f:
        f.write(b"not a real zip")
        f.flush()
        official_score, _ = FileAnalyzer.analyze_file(f.name, "sample.zip", "official_website")
        shortlink_score, _ = FileAnalyzer.analyze_file(f.name, "sample.zip", "shortlink")
        assert shortlink_score > official_score
        os.unlink(f.name)


def test_apk_permission_detection():
    with tempfile.NamedTemporaryFile(suffix=".apk", delete=False) as f:
        apk_path = f.name

    try:
        with zipfile.ZipFile(apk_path, "w") as archive:
            archive.writestr(
                "AndroidManifest.xml",
                """
                <manifest xmlns:android="http://schemas.android.com/apk/res/android">
                  <uses-permission android:name="android.permission.CAMERA" />
                  <uses-permission android:name="android.permission.READ_SMS" />
                </manifest>
                """,
            )

        score, findings = FileAnalyzer.analyze_file(apk_path, "sample.apk")
        assert score > 20
        assert any("Sensitive APK Permissions" in finding["title"] for finding in findings)
        assert any("android.permission.READ_SMS" in (finding.get("evidence") or "") for finding in findings)
    finally:
        os.unlink(apk_path)


def test_unsigned_pe_signature_detection():
    with tempfile.NamedTemporaryFile(suffix=".exe", delete=False) as f:
        data = bytearray(512)
        data[0:2] = b"MZ"
        struct.pack_into("<I", data, 0x3C, 0x80)
        data[0x80:0x84] = b"PE\0\0"
        struct.pack_into("<H", data, 0x84, 0x14C)
        struct.pack_into("<H", data, 0x94, 0xE0)
        struct.pack_into("<H", data, 0x98, 0x10B)
        struct.pack_into("<I", data, 0x98 + 112 + (4 * 8), 0)
        struct.pack_into("<I", data, 0x98 + 112 + (4 * 8) + 4, 0)
        f.write(data)
        f.flush()
        pe_path = f.name

    try:
        score, findings = FileAnalyzer.analyze_file(pe_path, "sample.exe")
        assert score >= 20
        assert any("Digital Signature Not Found" in finding["title"] for finding in findings)
    finally:
        os.unlink(pe_path)
