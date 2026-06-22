from datetime import datetime
from pathlib import Path
import hashlib
import mimetypes
import re
import uuid

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user_or_none
from app.core.config import settings
from app.db.models import Scan, ScanFinding, User
from app.db.session import get_db
from app.schemas import QuickAnalyzeRequest, ScanDetailResponse, ScanFindingResponse, ScanResponse
from app.services.analyzer import FileAnalyzer

router = APIRouter(prefix="/api/v1/scans", tags=["scans"])

Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

ALLOWED_SOURCE_TYPES = {
    "official_website",
    "trusted_repository",
    "email_link",
    "whatsapp_telegram",
    "unofficial_forum_or_site",
    "shortlink",
    "unknown",
}
GUEST_SESSION_PATTERN = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


def get_risk_level(score: float) -> str:
    if score < 20:
        return "SAFE"
    if score < 70:
        return "WARNING"
    return "DANGER"


def metadata_hash(filename: str, file_size: int, source_type: str) -> str:
    digest_source = f"{filename}|{file_size}|{source_type}".encode("utf-8", errors="ignore")
    return hashlib.sha256(digest_source).hexdigest()

async def save_upload_streaming(file: UploadFile, file_path: Path, max_size: int) -> dict:
    """Save upload in chunks so large files do not fill backend memory."""
    sha256_hash = hashlib.sha256()
    total_size = 0
    chunk_size = 1024 * 1024  # 1 MB

    with file_path.open("wb") as output_file:
        while True:
            chunk = await file.read(chunk_size)
            if not chunk:
                break

            total_size += len(chunk)
            if total_size > max_size:
                file_path.unlink(missing_ok=True)
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail="Ukuran file melebihi batas maksimum.",
                )

            sha256_hash.update(chunk)
            output_file.write(chunk)

    return {
        "file_size": total_size,
        "file_hash": sha256_hash.hexdigest(),
    }


def normalize_guest_session_id(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not GUEST_SESSION_PATTERN.fullmatch(value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Guest session ID tidak valid.",
        )
    return value


def assert_scan_access(scan: Scan, current_user: User | None, guest_session_id: str | None) -> None:
    """Allow only the scan owner or the browser session that created a guest scan."""
    if scan.user_id is not None:
        if not current_user or scan.user_id != current_user.id:
            raise HTTPException(status_code=404, detail="Scan tidak ditemukan.")
        return

    normalized_guest_session = normalize_guest_session_id(guest_session_id)
    if not normalized_guest_session or normalized_guest_session != scan.guest_session_id:
        raise HTTPException(status_code=404, detail="Scan tidak ditemukan.")


@router.post("/quick-analyze", response_model=ScanResponse)
def quick_analyze_file(
    payload: QuickAnalyzeRequest,
    x_guest_session_id: str | None = Header(default=None, alias="X-Guest-Session-ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_none),
):
    """Create a completed scan from browser metadata for large files.

    This keeps the scan flow under the UI time budget without uploading very large
    installers to the local backend. Findings clearly state when deep byte/archive
    inspection is limited.
    """
    filename = Path(payload.filename or "uploaded_file").name
    extension = (payload.file_extension or Path(filename).suffix.lower().lstrip(".")).lower().lstrip(".")

    if extension not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tipe file .{extension} belum didukung.",
        )

    if payload.source_type not in ALLOWED_SOURCE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sumber file tidak valid.",
        )

    if payload.file_size > settings.MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Ukuran file melebihi batas maksimum.",
        )

    guest_session_id = None
    if not current_user:
        guest_session_id = normalize_guest_session_id(x_guest_session_id)
        if not guest_session_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Guest session diperlukan untuk melakukan scan tanpa login.",
            )

    scan_id = str(uuid.uuid4())
    score, findings = FileAnalyzer.analyze_metadata(
        filename=filename,
        file_size=payload.file_size,
        source_type=payload.source_type,
        mime_type=payload.mime_type,
    )

    scan = Scan(
        id=scan_id,
        user_id=current_user.id if current_user else None,
        guest_session_id=guest_session_id,
        filename=filename,
        file_hash=payload.file_hash or metadata_hash(filename, payload.file_size, payload.source_type),
        file_size=payload.file_size,
        file_extension=extension,
        mime_type=payload.mime_type or "application/octet-stream",
        status="completed",
        source_type=payload.source_type,
        risk_score=score,
        risk_level=get_risk_level(score),
        completed_at=datetime.utcnow(),
    )
    db.add(scan)
    db.flush()

    for finding_data in findings:
        db.add(
            ScanFinding(
                scan_id=scan_id,
                category=finding_data["category"],
                severity=finding_data["severity"],
                title=finding_data["title"],
                description=finding_data.get("description"),
                evidence=finding_data.get("evidence"),
                remediation=finding_data.get("remediation"),
            )
        )

    db.commit()
    db.refresh(scan)
    return ScanResponse.model_validate(scan)


@router.post("/upload", response_model=ScanResponse)
async def upload_file(
    file: UploadFile = File(...),
    source_type: str = Form("unknown"),
    x_guest_session_id: str | None = Header(default=None, alias="X-Guest-Session-ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_none),
):
    filename = Path(file.filename or "uploaded_file").name
    extension = Path(filename).suffix.lower().lstrip(".")

    if extension not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tipe file .{extension} belum didukung.",
        )

    if source_type not in ALLOWED_SOURCE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sumber file tidak valid.",
        )

    guest_session_id = None
    if not current_user:
        guest_session_id = normalize_guest_session_id(x_guest_session_id)
        if not guest_session_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Guest session diperlukan untuk melakukan scan tanpa login.",
            )

    scan_id = str(uuid.uuid4())
    file_path = Path(settings.UPLOAD_DIR) / scan_id

    upload_metadata = await save_upload_streaming(file, file_path, settings.MAX_FILE_SIZE)
    mime_type, _ = mimetypes.guess_type(filename)
    metadata = {
        "filename": filename,
        "file_size": upload_metadata["file_size"],
        "file_hash": upload_metadata["file_hash"],
        "file_extension": extension,
        "mime_type": mime_type or "application/octet-stream",
    }
    scan = Scan(
        id=scan_id,
        user_id=current_user.id if current_user else None,
        guest_session_id=guest_session_id,
        filename=filename,
        file_hash=metadata["file_hash"],
        file_size=metadata["file_size"],
        file_extension=metadata["file_extension"],
        mime_type=metadata["mime_type"],
        status="pending",
        source_type=source_type,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)
    return ScanResponse.model_validate(scan)


@router.get("/{scan_id}", response_model=ScanResponse)
def get_scan(
    scan_id: str,
    x_guest_session_id: str | None = Header(default=None, alias="X-Guest-Session-ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_none),
):
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan tidak ditemukan.")
    assert_scan_access(scan, current_user, x_guest_session_id)
    return ScanResponse.model_validate(scan)


@router.post("/{scan_id}/analyze", response_model=ScanResponse)
def analyze_scan(
    scan_id: str,
    x_guest_session_id: str | None = Header(default=None, alias="X-Guest-Session-ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_none),
):
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan tidak ditemukan.")
    assert_scan_access(scan, current_user, x_guest_session_id)
    if scan.status != "pending":
        raise HTTPException(status_code=400, detail="Scan sudah dianalisis atau sedang diproses.")

    file_path = Path(settings.UPLOAD_DIR) / scan_id
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File sementara tidak ditemukan.")

    scan.status = "analyzing"
    db.commit()

    try:
        score, findings = FileAnalyzer.analyze_file(
            str(file_path),
            scan.filename,
            scan.source_type,
            timeout_seconds=settings.ANALYSIS_TIMEOUT_SECONDS,
            string_scan_limit_bytes=settings.STRING_SCAN_LIMIT_BYTES,
            max_archive_entries=settings.MAX_ARCHIVE_ENTRIES,
        )
        scan.status = "completed"
        scan.risk_score = score
        scan.risk_level = get_risk_level(score)
        scan.completed_at = datetime.utcnow()

        for finding_data in findings:
            db.add(
                ScanFinding(
                    scan_id=scan_id,
                    category=finding_data["category"],
                    severity=finding_data["severity"],
                    title=finding_data["title"],
                    description=finding_data.get("description"),
                    evidence=finding_data.get("evidence"),
                    remediation=finding_data.get("remediation"),
                )
            )

        db.commit()
        db.refresh(scan)
        return ScanResponse.model_validate(scan)
    except Exception as exc:
        scan.status = "failed"
        db.commit()
        raise HTTPException(status_code=500, detail=f"Analisis statis gagal: {exc}") from exc
    finally:
        # Raw uploaded files are temporary. Metadata and findings remain in the database.
        file_path.unlink(missing_ok=True)


@router.get("/{scan_id}/details", response_model=ScanDetailResponse)
def get_scan_details(
    scan_id: str,
    x_guest_session_id: str | None = Header(default=None, alias="X-Guest-Session-ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_none),
):
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan tidak ditemukan.")
    assert_scan_access(scan, current_user, x_guest_session_id)

    findings = db.query(ScanFinding).filter(ScanFinding.scan_id == scan_id).all()
    detail = ScanDetailResponse.model_validate(scan)
    detail.findings = [ScanFindingResponse.model_validate(finding) for finding in findings]
    return detail
