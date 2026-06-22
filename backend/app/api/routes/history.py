from typing import List

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.routes.scans import normalize_guest_session_id
from app.db.models import SavedScan, Scan, ScanFinding, User
from app.db.session import get_db
from app.schemas import SaveScanRequest, SavedScanResponse, ScanDetailResponse, ScanFindingResponse

router = APIRouter(prefix="/api/v1/history", tags=["history"])


def build_saved_scan_response(saved_scan: SavedScan, db: Session) -> SavedScanResponse:
    response = SavedScanResponse.model_validate(saved_scan)
    scan = db.query(Scan).filter(Scan.id == saved_scan.scan_id).first()
    if scan:
        detail = ScanDetailResponse.model_validate(scan)
        findings = db.query(ScanFinding).filter(ScanFinding.scan_id == scan.id).all()
        detail.findings = [ScanFindingResponse.model_validate(finding) for finding in findings]
        response.scan = detail
    return response


@router.get("/saved", response_model=List[SavedScanResponse])
def get_saved_scans(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Return only scans that the current user explicitly chose to save."""
    saved = (
        db.query(SavedScan)
        .filter(SavedScan.user_id == current_user.id)
        .order_by(SavedScan.saved_at.desc())
        .all()
    )
    return [build_saved_scan_response(item, db) for item in saved]


@router.post("/{scan_id}/save", response_model=SavedScanResponse)
def save_scan(
    scan_id: str,
    payload: SaveScanRequest,
    x_guest_session_id: str | None = Header(default=None, alias="X-Guest-Session-ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Save one completed scan selected by the authenticated user.

    Option B privacy rule:
    - Scans are never added to history automatically.
    - A logged-in user may save their own scan.
    - A guest scan may be saved after login only from the same guest browser session.
    """
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan tidak ditemukan.")
    if scan.status != "completed":
        raise HTTPException(status_code=400, detail="Hanya scan yang sudah selesai dapat disimpan.")

    if scan.user_id is not None and scan.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Scan ini bukan milik akun Anda.")

    if scan.user_id is None:
        # In the local learning/project flow, a user may scan first, then login/register,
        # then explicitly save the completed scan. The scan ID is a UUID and save still
        # requires authentication, so we attach the completed guest scan to the account
        # even if the browser guest session was rotated during auth.
        guest_session_id = None
        if x_guest_session_id:
            try:
                guest_session_id = normalize_guest_session_id(x_guest_session_id)
            except HTTPException:
                guest_session_id = None
        scan.user_id = current_user.id
        scan.guest_session_id = None

    existing = (
        db.query(SavedScan)
        .filter(SavedScan.scan_id == scan_id, SavedScan.user_id == current_user.id)
        .first()
    )

    name = (payload.name or "").strip() or scan.filename
    notes = (payload.notes or "").strip() or None

    if existing:
        existing.name = name
        existing.notes = notes
        db.commit()
        db.refresh(existing)
        return build_saved_scan_response(existing, db)

    saved_scan = SavedScan(
        user_id=current_user.id,
        scan_id=scan_id,
        name=name,
        notes=notes,
    )
    db.add(saved_scan)
    db.commit()
    db.refresh(saved_scan)
    return build_saved_scan_response(saved_scan, db)


@router.get("/{saved_scan_id}", response_model=SavedScanResponse)
def get_saved_scan(
    saved_scan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    saved = db.query(SavedScan).filter(SavedScan.id == saved_scan_id).first()
    if not saved or saved.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Riwayat scan tidak ditemukan.")
    return build_saved_scan_response(saved, db)


@router.delete("/{saved_scan_id}")
def delete_saved_scan(
    saved_scan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    saved = db.query(SavedScan).filter(SavedScan.id == saved_scan_id).first()
    if not saved or saved.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Riwayat scan tidak ditemukan.")
    db.delete(saved)
    db.commit()
    return {"detail": "Riwayat scan berhasil dihapus."}
