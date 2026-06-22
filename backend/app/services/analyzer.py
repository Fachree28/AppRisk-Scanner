import hashlib
import mimetypes
import re
import struct
import time
import zipfile
from pathlib import Path
from typing import Dict, List, Tuple


class FileAnalyzer:
    """Static-only file risk analysis.

    This service never executes uploaded files. It only inspects metadata, names,
    archive listings, and a limited readable-string window. The result is an early
    risk indicator, not a malware verdict.
    """

    SUSPICIOUS_STRINGS = [
        "powershell",
        "encodedcommand",
        "invoke-webrequest",
        "invoke-restmethod",
        "frombase64string",
        "cmd.exe",
        "wscript",
        "cscript",
        "reg add",
        "rundll32",
        "mshta",
        "schtasks",
        "bitsadmin",
        "curl",
        "wget",
        "http://",
        "https://",
    ]

    EXECUTABLE_EXTENSIONS = {".exe", ".msi", ".dll", ".scr", ".jar", ".apk"}
    SCRIPT_EXTENSIONS = {".bat", ".cmd", ".ps1", ".vbs", ".js", ".sh"}
    RISKY_EXTENSIONS = EXECUTABLE_EXTENSIONS | SCRIPT_EXTENSIONS

    SOURCE_WEIGHTS = {
        "official_website": -8.0,
        "trusted_repository": -3.0,
        "email_link": 8.0,
        "whatsapp_telegram": 10.0,
        "unofficial_forum_or_site": 14.0,
        "shortlink": 31.0,
        "unknown": 7.0,
    }

    SOURCE_LABELS = {
        "official_website": "Website resmi",
        "trusted_repository": "Repository terpercaya",
        "email_link": "Link dari email",
        "whatsapp_telegram": "WhatsApp / Telegram",
        "unofficial_forum_or_site": "Forum atau website tidak resmi",
        "shortlink": "Shortlink",
        "unknown": "Sumber tidak diketahui",
    }

    SCRIPT_BEHAVIOR_PATTERNS = {
        "download_command": ["invoke-webrequest", "invoke-restmethod", "curl ", "wget ", "bitsadmin"],
        "encoded_execution": ["encodedcommand", "frombase64string", "-enc "],
        "system_change": ["reg add", "schtasks", "net user", "sc create"],
        "suspicious_launcher": ["cmd.exe", "powershell", "wscript", "cscript", "mshta", "rundll32"],
    }

    APK_SENSITIVE_PERMISSIONS = {
        "android.permission.READ_SMS": ("HIGH", 12.0, "membaca SMS"),
        "android.permission.SEND_SMS": ("HIGH", 12.0, "mengirim SMS"),
        "android.permission.RECEIVE_SMS": ("HIGH", 10.0, "menerima SMS"),
        "android.permission.READ_CONTACTS": ("MEDIUM", 8.0, "membaca kontak"),
        "android.permission.WRITE_CONTACTS": ("MEDIUM", 8.0, "mengubah kontak"),
        "android.permission.READ_CALL_LOG": ("HIGH", 10.0, "membaca riwayat panggilan"),
        "android.permission.RECORD_AUDIO": ("MEDIUM", 8.0, "mengakses mikrofon"),
        "android.permission.CAMERA": ("MEDIUM", 7.0, "mengakses kamera"),
        "android.permission.ACCESS_FINE_LOCATION": ("MEDIUM", 8.0, "mengakses lokasi presisi"),
        "android.permission.ACCESS_COARSE_LOCATION": ("LOW", 5.0, "mengakses lokasi perkiraan"),
        "android.permission.READ_EXTERNAL_STORAGE": ("LOW", 4.0, "membaca penyimpanan"),
        "android.permission.WRITE_EXTERNAL_STORAGE": ("LOW", 5.0, "menulis penyimpanan"),
        "android.permission.REQUEST_INSTALL_PACKAGES": ("HIGH", 14.0, "meminta instalasi aplikasi lain"),
        "android.permission.SYSTEM_ALERT_WINDOW": ("HIGH", 14.0, "menampilkan overlay di atas aplikasi lain"),
        "android.permission.BIND_ACCESSIBILITY_SERVICE": ("HIGH", 16.0, "menggunakan accessibility service"),
        "android.permission.QUERY_ALL_PACKAGES": ("MEDIUM", 8.0, "melihat daftar aplikasi terpasang"),
    }

    @staticmethod
    def calculate_hash(file_path: str) -> str:
        sha256_hash = hashlib.sha256()
        with open(file_path, "rb") as file_handle:
            for byte_block in iter(lambda: file_handle.read(1024 * 1024), b""):
                sha256_hash.update(byte_block)
        return sha256_hash.hexdigest()

    @staticmethod
    def get_file_metadata(file_path: str, filename: str) -> Dict:
        path = Path(file_path)
        size = path.stat().st_size
        mime_type, _ = mimetypes.guess_type(filename)
        return {
            "filename": filename,
            "file_size": size,
            "file_hash": FileAnalyzer.calculate_hash(file_path),
            "file_extension": Path(filename).suffix.lower().lstrip("."),
            "mime_type": mime_type or "application/octet-stream",
        }

    @staticmethod
    def _finding(category: str, severity: str, title: str, description: str, evidence: str, remediation: str) -> Dict:
        return {
            "category": category,
            "severity": severity,
            "title": title,
            "description": description,
            "evidence": evidence,
            "remediation": remediation,
        }

    @staticmethod
    def _source_score(source_type: str) -> Tuple[float, List[Dict]]:
        weight = FileAnalyzer.SOURCE_WEIGHTS.get(source_type, FileAnalyzer.SOURCE_WEIGHTS["unknown"])
        if weight <= 0:
            return weight, []

        label = FileAnalyzer.SOURCE_LABELS.get(source_type, "Sumber tidak diketahui")
        finding = FileAnalyzer._finding(
            category="Source Indicator",
            severity="MEDIUM" if weight >= 10 else "LOW",
            title="Source Requires Extra Caution",
            description=f"File berasal dari sumber yang perlu diverifikasi lebih lanjut: {label}.",
            evidence=f"Source type: {source_type}",
            remediation="Pastikan sumber file dapat dipercaya sebelum membuka, mengekstrak, atau meng-install file.",
        )
        return weight, [finding]

    @staticmethod
    def _inspect_zip(file_path: str, deadline: float | None = None, max_entries: int = 1000) -> Tuple[float, List[Dict]]:
        score = 0.0
        findings: List[Dict] = []

        try:
            with zipfile.ZipFile(file_path, "r") as archive:
                entries = archive.infolist()

                print("=== ZIP CONTENTS ===")

                for entry in entries:
                    print(entry.filename)
                    
                total_entries = len(entries)
                if total_entries > max_entries:
                    findings.append(
                        FileAnalyzer._finding(
                            category="Archive Analysis",
                            severity="LOW",
                            title="Archive Entry Limit Applied",
                            description="Jumlah file di dalam arsip terlalu banyak, sehingga hanya sebagian entry awal yang diperiksa.",
                            evidence=f"Total entries: {total_entries}, inspected entries: {max_entries}",
                            remediation="Gunakan hasil ini sebagai pemeriksaan awal dan lakukan pemeriksaan tambahan jika sumber file tidak dipercaya.",
                        )
                    )
                    score += 3.0
                    entries = entries[:max_entries]

                encrypted_entries = [entry.filename for entry in entries if entry.flag_bits & 0x1]
                executable_entries = []
                script_entries = []
                dll_entries = []

                for entry in entries:
                    if deadline and time.monotonic() > deadline:
                        findings.append(
                            FileAnalyzer._finding(
                                category="Analysis Limit",
                                severity="LOW",
                                title="Analysis Time Limit Reached",
                                description="Analisis isi arsip dihentikan sebagian karena mencapai batas waktu maksimum.",
                                evidence="Time limit reached during archive inspection",
                                remediation="Gunakan hasil ini sebagai pemeriksaan awal dan lakukan scan tambahan jika file berasal dari sumber tidak dikenal.",
                            )
                        )
                        break
                    name = entry.filename.lower()
                    ext = Path(name).suffix.lower()
                    if ext in FileAnalyzer.EXECUTABLE_EXTENSIONS:
                        executable_entries.append(entry.filename)
                    if ext in FileAnalyzer.SCRIPT_EXTENSIONS:
                        script_entries.append(entry.filename)
                    if ext == ".dll":
                        dll_entries.append(entry.filename)

                    try:
                        if entry.file_size < 500000:

                            content = archive.read(entry).decode(
                                "utf-8",
                                errors="ignore"
                            ).lower()

                            matched = []

                            for pattern in FileAnalyzer.SUSPICIOUS_STRINGS:
                                if pattern in content:
                                    matched.append(pattern)

                            if matched:
                                findings.append(
                                    ...
                                )

                                score += min(20.0, 5 + len(matched) * 2)

                    except Exception:
                        pass

                if encrypted_entries:
                    findings.append(
                        FileAnalyzer._finding(
                            category="Archive Analysis",
                            severity="LOW",
                            title="Archive Content Analysis Limited",
                            description="Sebagian isi arsip terenkripsi atau dilindungi password sehingga tidak dapat diperiksa sepenuhnya.",
                            evidence=f"Encrypted entries: {len(encrypted_entries)}",
                            remediation="Jangan langsung menyimpulkan file berbahaya, tetapi verifikasi sumber dan lakukan pemeriksaan tambahan.",
                        )
                    )
                    score += 4.0

                if executable_entries:
                    findings.append(
                        FileAnalyzer._finding(
                            category="Archive Contents",
                            severity="CRITICAL",
                            title="Executable Found in Archive",
                            description="Arsip berisi file executable atau paket instalasi yang dapat menjalankan kode.",
                            evidence=", ".join(executable_entries[:8]),
                            remediation="Jangan mengekstrak atau menjalankan file tersebut sebelum sumbernya terverifikasi.",
                        )
                    )
                    score += min(34.0, 22.0 + len(executable_entries) * 4.0)

                if script_entries:
                    findings.append(
                        FileAnalyzer._finding(
                            category="Archive Contents",
                            severity="HIGH",
                            title="Script Found in Archive",
                            description="Arsip berisi script yang dapat menjalankan perintah pada perangkat.",
                            evidence=", ".join(script_entries[:8]),
                            remediation="Periksa isi script secara manual dan jangan menjalankannya jika sumber tidak dipercaya.",
                        )
                    )
                    score += min(26.0, 16.0 + len(script_entries) * 3.0)

                if dll_entries and (executable_entries or script_entries):
                    findings.append(
                        FileAnalyzer._finding(
                            category="DLL Context",
                            severity="MEDIUM",
                            title="DLL Found in Suspicious Context",
                            description="DLL ditemukan bersama executable atau script di dalam arsip.",
                            evidence=", ".join(dll_entries[:8]),
                            remediation="Validasi publisher dan struktur paket sebelum digunakan.",
                        )
                    )
                    score += 10.0

                suspicious_names = [
                    entry.filename
                    for entry in entries
                    if any(pattern in entry.filename.lower() for pattern in FileAnalyzer.SUSPICIOUS_STRINGS)
                ]
                if suspicious_names:
                    findings.append(
                        FileAnalyzer._finding(
                            category="Archive Contents",
                            severity="MEDIUM",
                            title="Suspicious Filename in Archive",
                            description="Nama file di dalam arsip mengandung pola yang perlu diperiksa lebih lanjut.",
                            evidence=", ".join(suspicious_names[:8]),
                            remediation="Tinjau isi arsip dan hindari menjalankan file yang tidak dikenal.",
                        )
                    )
                    score += min(15.0, 5.0 + len(suspicious_names) * 2.0)

        except zipfile.BadZipFile:
            findings.append(
                FileAnalyzer._finding(
                    category="Archive Analysis",
                    severity="LOW",
                    title="Archive Could Not Be Read",
                    description="File berformat ZIP tidak dapat dibaca sebagai arsip yang valid.",
                    evidence="BadZipFile",
                    remediation="Pastikan file tidak rusak dan berasal dari sumber yang dapat dipercaya.",
                )
            )
            score += 5.0

        return score, findings

    @staticmethod
    def _inspect_script_behavior(file_path: str, limit_bytes: int = 2_000_000) -> Tuple[float, List[Dict]]:
        findings: List[Dict] = []
        score = 0.0
        try:
            with open(file_path, "rb") as file_handle:
                content = file_handle.read(limit_bytes)
            text_content = content.decode("utf-8", errors="ignore").lower()
        except OSError:
            return score, findings

        for category, patterns in FileAnalyzer.SCRIPT_BEHAVIOR_PATTERNS.items():
            matched = [pattern for pattern in patterns if pattern in text_content]
            if not matched:
                continue

            if category == "encoded_execution":
                severity = "HIGH"
                add_score = 18.0
                title = "Encoded Command Pattern Detected"
                description = "Script mengandung pola command terenkripsi atau obfuscation yang sering dipakai untuk menyembunyikan perintah."
            elif category == "download_command":
                severity = "HIGH"
                add_score = 14.0
                title = "Download Command Detected"
                description = "Script mengandung perintah untuk mengunduh konten dari internet."
            elif category == "system_change":
                severity = "HIGH"
                add_score = 16.0
                title = "System Modification Command Detected"
                description = "Script mengandung perintah yang dapat mengubah konfigurasi sistem."
            else:
                severity = "MEDIUM"
                add_score = 10.0
                title = "Suspicious Launcher Detected"
                description = "Script mengandung launcher atau interpreter yang perlu diperiksa lebih lanjut."

            findings.append(
                FileAnalyzer._finding(
                    category="Script Behavior Checker",
                    severity=severity,
                    title=title,
                    description=description,
                    evidence=", ".join(matched),
                    remediation="Jangan menjalankan script sebelum memahami isi perintah dan memastikan sumber file dapat dipercaya.",
                )
            )
            score += add_score

        return min(score, 35.0), findings

    @staticmethod
    def _inspect_readable_strings(file_path: str, limit_bytes: int = 2_000_000) -> Tuple[float, List[Dict]]:
        findings: List[Dict] = []
        score = 0.0
        try:
            with open(file_path, "rb") as file_handle:
                content = file_handle.read(limit_bytes)
            text_content = content.decode("utf-8", errors="ignore").lower()
        except OSError:
            return score, findings

        matched = []
        for pattern in FileAnalyzer.SUSPICIOUS_STRINGS:
            if pattern in text_content:
                matched.append(pattern)

        if matched:
            findings.append(
                FileAnalyzer._finding(
                    category="Archive Contents",
                    severity="HIGH",
                    title="Suspicious Strings Inside Archive",
                    description="File di dalam arsip mengandung string yang perlu diperiksa lebih lanjut.",
                    evidence=", ".join(matched[:10]),
                    remediation="Periksa isi file sebelum dijalankan atau diekstrak."
                )
            )

            score += min(20.0, 5 + len(matched) * 2)

        url_matches = re.findall(r"https?://[^\s\x00\"'<>]+", text_content)
        if url_matches:
            findings.append(
                FileAnalyzer._finding(
                    category="Network Indicator",
                    severity="LOW",
                    title="URL References Detected",
                    description="File mengandung referensi URL. Referensi ini belum tentu berbahaya, tetapi perlu diperiksa.",
                    evidence=", ".join(url_matches[:5]),
                    remediation="Verifikasi domain tujuan sebelum menjalankan file.",
                )
            )
            score += min(8.0, len(url_matches) * 2.0)

        return score, findings

    @staticmethod
    def _pe_certificate_table_size(file_path: str) -> int:
        try:
            with open(file_path, "rb") as file_handle:
                data = file_handle.read(4096)
                if len(data) < 0x40 or data[:2] != b"MZ":
                    return 0

                pe_offset = struct.unpack_from("<I", data, 0x3C)[0]
                if pe_offset + 24 > len(data):
                    file_handle.seek(pe_offset)
                    data = file_handle.read(512)
                    pe_offset = 0

                if data[pe_offset : pe_offset + 4] != b"PE\0\0":
                    return 0

                optional_header_offset = pe_offset + 24
                magic = struct.unpack_from("<H", data, optional_header_offset)[0]
                directory_offset = optional_header_offset + (112 if magic == 0x10B else 128 if magic == 0x20B else 0)
                security_directory_offset = directory_offset + (4 * 8)
                if directory_offset == optional_header_offset or security_directory_offset + 8 > len(data):
                    return 0

                _, certificate_size = struct.unpack_from("<II", data, security_directory_offset)
                return certificate_size
        except (OSError, struct.error):
            return 0

    @staticmethod
    def _inspect_digital_signature(file_path: str, suffix: str) -> Tuple[float, List[Dict]]:
        if suffix not in {".exe", ".dll", ".scr"}:
            return 0.0, [
                FileAnalyzer._finding(
                    category="Digital Signature Check",
                    severity="LOW",
                    title="Digital Signature Verification Limited",
                    description="Tipe file ini belum memiliki pemeriksaan signature mendalam pada MVP.",
                    evidence=f"Extension: {suffix}",
                    remediation="Validasi publisher dengan alat sistem operasi sebelum menjalankan file.",
                )
            ]

        certificate_size = FileAnalyzer._pe_certificate_table_size(file_path)
        if certificate_size > 0:
            return -4.0, [
                FileAnalyzer._finding(
                    category="Digital Signature Check",
                    severity="LOW",
                    title="Digital Signature Present",
                    description="File PE memiliki certificate table yang menunjukkan tanda tangan digital terlampir.",
                    evidence=f"Certificate table size: {certificate_size} bytes",
                    remediation="Tetap cek nama publisher dan pastikan sumber unduhan resmi sebelum menjalankan file.",
                )
            ]

        return 12.0, [
            FileAnalyzer._finding(
                category="Digital Signature Check",
                severity="MEDIUM",
                title="Digital Signature Not Found",
                description="File PE tidak memiliki certificate table, sehingga publisher tidak dapat diverifikasi dari metadata signature.",
                evidence="PE certificate table size: 0 bytes",
                remediation="Hindari menjalankan file unsigned dari sumber tidak dikenal. Cari versi resmi yang ditandatangani publisher.",
            )
        ]

    @staticmethod
    def _decode_utf8_string_pool_entry(data: bytes, offset: int) -> Tuple[str, int]:
        def read_length(cursor: int) -> Tuple[int, int]:
            value = data[cursor]
            cursor += 1
            if value & 0x80:
                value = ((value & 0x7F) << 8) | data[cursor]
                cursor += 1
            return value, cursor

        _, offset = read_length(offset)
        byte_length, offset = read_length(offset)
        raw = data[offset : offset + byte_length]
        return raw.decode("utf-8", errors="ignore"), offset + byte_length + 1

    @staticmethod
    def _decode_utf16_string_pool_entry(data: bytes, offset: int) -> Tuple[str, int]:
        length = struct.unpack_from("<H", data, offset)[0]
        offset += 2
        if length & 0x8000:
            length = ((length & 0x7FFF) << 16) | struct.unpack_from("<H", data, offset)[0]
            offset += 2
        raw = data[offset : offset + (length * 2)]
        return raw.decode("utf-16le", errors="ignore"), offset + (length * 2) + 2

    @staticmethod
    def _extract_android_manifest_strings(manifest_data: bytes) -> List[str]:
        strings: List[str] = []
        try:
            if len(manifest_data) >= 28 and struct.unpack_from("<H", manifest_data, 0)[0] == 0x0003:
                offset = 8
                while offset + 28 <= len(manifest_data):
                    chunk_type, _, chunk_size = struct.unpack_from("<HHI", manifest_data, offset)
                    if chunk_type == 0x0001:
                        string_count, _, flags, strings_start, _ = struct.unpack_from("<IIIII", manifest_data, offset + 8)
                        is_utf8 = bool(flags & 0x00000100)
                        offsets_start = offset + 28
                        base = offset + strings_start
                        for index in range(min(string_count, 5000)):
                            string_offset = struct.unpack_from("<I", manifest_data, offsets_start + index * 4)[0]
                            cursor = base + string_offset
                            if cursor >= len(manifest_data):
                                continue
                            value, _ = (
                                FileAnalyzer._decode_utf8_string_pool_entry(manifest_data, cursor)
                                if is_utf8
                                else FileAnalyzer._decode_utf16_string_pool_entry(manifest_data, cursor)
                            )
                            if value:
                                strings.append(value)
                        break
                    offset += chunk_size if chunk_size > 0 else 8
        except (IndexError, struct.error, UnicodeDecodeError):
            strings = []

        if strings:
            return strings

        decoded_candidates = [
            manifest_data.decode("utf-8", errors="ignore"),
            manifest_data.decode("utf-16le", errors="ignore"),
        ]
        return decoded_candidates

    @staticmethod
    def _inspect_apk_permissions(file_path: str) -> Tuple[float, List[Dict]]:
        try:
            with zipfile.ZipFile(file_path, "r") as archive:
                manifest_data = archive.read("AndroidManifest.xml")
        except (KeyError, zipfile.BadZipFile, OSError):
            return 6.0, [
                FileAnalyzer._finding(
                    category="APK Permission Analyzer",
                    severity="LOW",
                    title="APK Manifest Could Not Be Read",
                    description="AndroidManifest.xml tidak dapat dibaca, sehingga permission aplikasi belum bisa diverifikasi.",
                    evidence="AndroidManifest.xml missing or unreadable",
                    remediation="Periksa APK dengan alat Android khusus sebelum instalasi.",
                )
            ]

        manifest_strings = FileAnalyzer._extract_android_manifest_strings(manifest_data)
        manifest_text = "\n".join(manifest_strings)
        permissions = sorted(set(re.findall(r"android\.permission\.[A-Z0-9_]+", manifest_text)))
        sensitive = [permission for permission in permissions if permission in FileAnalyzer.APK_SENSITIVE_PERMISSIONS]

        if not permissions:
            return 2.0, [
                FileAnalyzer._finding(
                    category="APK Permission Analyzer",
                    severity="LOW",
                    title="No APK Permissions Detected",
                    description="Manifest APK terbaca, tetapi permission Android eksplisit tidak ditemukan.",
                    evidence="Permissions: 0",
                    remediation="Tetap install APK hanya dari sumber resmi.",
                )
            ]

        if sensitive:
            highest = "MEDIUM"
            score = 0.0
            descriptions = []
            for permission in sensitive:
                severity, add_score, label = FileAnalyzer.APK_SENSITIVE_PERMISSIONS[permission]
                score += add_score
                descriptions.append(label)
                if severity == "HIGH":
                    highest = "HIGH"

            return min(score, 35.0), [
                FileAnalyzer._finding(
                    category="APK Permission Analyzer",
                    severity=highest,
                    title="Sensitive APK Permissions Detected",
                    description="APK meminta permission sensitif: " + ", ".join(sorted(set(descriptions))) + ".",
                    evidence=", ".join(sensitive[:12]),
                    remediation="Pastikan permission sesuai fungsi aplikasi dan gunakan sumber resmi sebelum instalasi.",
                )
            ]

        return 1.0, [
            FileAnalyzer._finding(
                category="APK Permission Analyzer",
                severity="LOW",
                title="APK Permissions Reviewed",
                description="Permission APK berhasil dibaca dan tidak termasuk daftar permission sensitif utama.",
                evidence=", ".join(permissions[:12]),
                remediation="Tetap cek reputasi aplikasi dan sumber unduhan sebelum instalasi.",
            )
        ]


    @staticmethod
    def analyze_metadata(
        filename: str,
        file_size: int,
        source_type: str = "unknown",
        mime_type: str | None = None,
    ) -> Tuple[float, List[Dict]]:
        """Fast metadata-only analysis used for large files.

        This path avoids uploading multi-hundred-MB installers just to keep the UI
        responsive. It evaluates source, extension, filename structure, and file
        type context. It intentionally records that deep byte/archive inspection is
        limited because the raw file was not uploaded to the backend.
        """
        findings: List[Dict] = []
        score = 0.0
        lower_name = filename.lower()
        suffix = Path(lower_name).suffix.lower()

        source_score, source_findings = FileAnalyzer._source_score(source_type)
        score += source_score
        findings.extend(source_findings)

        parts = lower_name.split(".")
        if len(parts) > 2 and suffix in FileAnalyzer.RISKY_EXTENSIONS:
            findings.append(
                FileAnalyzer._finding(
                    category="File Structure",
                    severity="HIGH",
                    title="Double Extension Detected",
                    description="Nama file menggunakan lebih dari satu ekstensi dan berakhir dengan tipe berisiko.",
                    evidence=f"Filename: {filename}",
                    remediation="Jangan membuka file sebelum memastikan nama dan sumbernya benar.",
                )
            )
            score += 25.0

        if suffix in FileAnalyzer.RISKY_EXTENSIONS:
            severity = "HIGH" if suffix in FileAnalyzer.SCRIPT_EXTENSIONS else "MEDIUM"
            findings.append(
                FileAnalyzer._finding(
                    category="File Type",
                    severity=severity,
                    title="Risky File Extension",
                    description=f"Ekstensi {suffix} dapat menjalankan kode atau memasang aplikasi.",
                    evidence=f"Extension: {suffix}",
                    remediation="Gunakan file hanya jika publisher dan sumbernya dapat dipercaya.",
                )
            )
            score += 14.0 if suffix in FileAnalyzer.SCRIPT_EXTENSIONS else 10.0

        if suffix == ".zip":
            findings.append(
                FileAnalyzer._finding(
                    category="Archive Analysis",
                    severity="LOW",
                    title="Archive Content Analysis Limited",
                    description="Preview cepat tidak mengunggah seluruh arsip, sehingga isi ZIP/RAR belum diperiksa mendalam pada mode cepat.",
                    evidence="Metadata-only fast scan",
                    remediation="Jika arsip berasal dari sumber tidak dikenal, lakukan scan lanjutan atau periksa isi arsip secara manual sebelum mengekstrak.",
                )
            )
            score += 5.0
        elif suffix == ".rar":
            findings.append(
                FileAnalyzer._finding(
                    category="Archive Analysis",
                    severity="LOW",
                    title="RAR Analysis Limited",
                    description="Analisis isi RAR belum tersedia penuh pada MVP lintas platform ini.",
                    evidence="Metadata-only fast scan",
                    remediation="Lakukan pemeriksaan tambahan dengan alat yang mendukung RAR sebelum mengekstrak file.",
                )
            )
            score += 5.0
        elif suffix == ".apk":
            findings.append(
                FileAnalyzer._finding(
                    category="APK Permission Analyzer",
                    severity="LOW",
                    title="APK Permission Analysis Limited",
                    description="Pemeriksaan manifest dan permission APK masih terbatas pada mode cepat.",
                    evidence="Metadata-only fast scan",
                    remediation="Periksa permission aplikasi dan gunakan sumber resmi sebelum instalasi.",
                )
            )
            score += 4.0
        elif suffix in {".exe", ".msi", ".dll"}:
            findings.append(
                FileAnalyzer._finding(
                    category="Digital Signature Check",
                    severity="LOW",
                    title="Digital Signature Verification Limited",
                    description="Verifikasi trust-chain tanda tangan digital belum tersedia penuh pada mode cepat.",
                    evidence="Metadata-only fast scan",
                    remediation="Validasi publisher dengan alat sistem operasi sebelum menjalankan file.",
                )
            )
            score += 3.0

        if file_size >= 100 * 1024 * 1024:
            findings.append(
                FileAnalyzer._finding(
                    category="Performance Limit",
                    severity="LOW",
                    title="Large File Fast Scan Applied",
                    description="File berukuran besar dianalisis menggunakan mode cepat agar proses selesai dalam batas waktu aplikasi.",
                    evidence=f"File size: {file_size} bytes",
                    remediation="Gunakan hasil ini sebagai deteksi awal. Untuk keputusan akhir, validasi publisher dan lakukan scan antivirus tambahan.",
                )
            )
            score += 3.0

        if mime_type:
            expected_binary = suffix in FileAnalyzer.EXECUTABLE_EXTENSIONS or suffix in {".zip", ".rar"}
            if expected_binary and mime_type.startswith("text/"):
                findings.append(
                    FileAnalyzer._finding(
                        category="MIME Indicator",
                        severity="LOW",
                        title="MIME Type Looks Unusual",
                        description="Tipe MIME browser tidak sesuai dengan ekstensi yang umum untuk file ini.",
                        evidence=f"MIME: {mime_type}",
                        remediation="Pastikan file tidak dipalsukan dan berasal dari sumber tepercaya.",
                    )
                )
                score += 4.0

        return max(0.0, min(100.0, round(score, 1))), findings

    @staticmethod
    def analyze_file(
        file_path: str,
        filename: str,
        source_type: str = "unknown",
        timeout_seconds: int = 30,
        string_scan_limit_bytes: int = 2_000_000,
        max_archive_entries: int = 1000,
    ) -> Tuple[float, List[Dict]]:
        findings: List[Dict] = []
        score = 0.0
        lower_name = filename.lower()
        suffix = Path(lower_name).suffix.lower()
        deadline = time.monotonic() + timeout_seconds

        source_score, source_findings = FileAnalyzer._source_score(source_type)
        score += source_score
        findings.extend(source_findings)

        parts = lower_name.split(".")
        if len(parts) > 2 and suffix in FileAnalyzer.RISKY_EXTENSIONS:
            findings.append(
                FileAnalyzer._finding(
                    category="File Structure",
                    severity="HIGH",
                    title="Double Extension Detected",
                    description="Nama file menggunakan lebih dari satu ekstensi dan berakhir dengan tipe berisiko.",
                    evidence=f"Filename: {filename}",
                    remediation="Jangan membuka file sebelum memastikan nama dan sumbernya benar.",
                )
            )
            score += 25.0

        if suffix in FileAnalyzer.RISKY_EXTENSIONS:
            severity = "HIGH" if suffix in FileAnalyzer.SCRIPT_EXTENSIONS else "MEDIUM"
            findings.append(
                FileAnalyzer._finding(
                    category="File Type",
                    severity=severity,
                    title="Risky File Extension",
                    description=f"Ekstensi {suffix} dapat menjalankan kode atau memasang aplikasi.",
                    evidence=f"Extension: {suffix}",
                    remediation="Gunakan file hanya jika publisher dan sumbernya dapat dipercaya.",
                )
            )
            score += 14.0 if suffix in FileAnalyzer.SCRIPT_EXTENSIONS else 10.0

        if suffix == ".zip":
            zip_score, zip_findings = FileAnalyzer._inspect_zip(file_path, deadline=deadline, max_entries=max_archive_entries)
            score += zip_score
            findings.extend(zip_findings)
        elif suffix == ".rar":
            findings.append(
                FileAnalyzer._finding(
                    category="Archive Analysis",
                    severity="LOW",
                    title="RAR Analysis Limited",
                    description="Analisis isi RAR belum tersedia penuh pada MVP lintas platform ini.",
                    evidence="RAR parser not enabled",
                    remediation="Lakukan pemeriksaan tambahan dengan alat yang mendukung RAR sebelum mengekstrak file.",
                )
            )
        elif suffix == ".apk":
            apk_score, apk_findings = FileAnalyzer._inspect_apk_permissions(file_path)
            score += apk_score
            findings.extend(apk_findings)
        elif suffix in {".exe", ".msi", ".dll"}:
            signature_score, signature_findings = FileAnalyzer._inspect_digital_signature(file_path, suffix)
            score += signature_score
            findings.extend(signature_findings)

        if suffix in FileAnalyzer.SCRIPT_EXTENSIONS:
            script_score, script_findings = FileAnalyzer._inspect_script_behavior(file_path, limit_bytes=string_scan_limit_bytes)
            score += script_score
            findings.extend(script_findings)

        string_score, string_findings = FileAnalyzer._inspect_readable_strings(file_path, limit_bytes=string_scan_limit_bytes)
        score += string_score
        findings.extend(string_findings)

        if time.monotonic() > deadline:
            findings.append(
                FileAnalyzer._finding(
                    category="Analysis Limit",
                    severity="LOW",
                    title="Analysis Completed With Time Limit",
                    description="Sebagian pemeriksaan dibatasi agar proses analisis tidak berjalan terlalu lama.",
                    evidence=f"Timeout setting: {timeout_seconds} seconds",
                    remediation="Jika sumber file tidak dipercaya, lakukan pemeriksaan lanjutan dengan antivirus atau sandbox khusus.",
                )
            )

        return max(0.0, min(100.0, round(score, 1))), findings
