from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=80)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not any(char.isalpha() for char in value) or not any(char.isdigit() for char in value):
            raise ValueError("Password harus mengandung minimal satu huruf dan satu angka")
        return value

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str) -> str:
        value = " ".join(value.strip().split())
        if len(value) < 2:
            raise ValueError("Nama akun wajib diisi")
        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: Optional[str]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class ScanFindingResponse(BaseModel):
    id: int
    category: str
    severity: str
    title: str
    description: Optional[str]
    evidence: Optional[str]
    remediation: Optional[str]

    model_config = ConfigDict(from_attributes=True)


class ScanMetadata(BaseModel):
    filename: str
    file_size: int
    file_hash: str
    file_extension: str
    mime_type: Optional[str]
    uploaded_at: datetime


class ScanResponse(BaseModel):
    id: str
    filename: str
    file_hash: str
    file_size: int
    file_extension: str
    status: str
    risk_score: Optional[float]
    risk_level: Optional[str]
    source_type: str
    uploaded_at: datetime
    completed_at: Optional[datetime]

    model_config = ConfigDict(from_attributes=True)


class ScanDetailResponse(ScanResponse):
    findings: List[ScanFindingResponse]


class QuickAnalyzeRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    file_size: int = Field(ge=0)
    file_extension: str = Field(min_length=1, max_length=20)
    mime_type: Optional[str] = None
    source_type: str = "unknown"
    file_hash: Optional[str] = None


class SaveScanRequest(BaseModel):
    name: Optional[str] = None
    notes: Optional[str] = None


class SavedScanResponse(BaseModel):
    id: int
    scan_id: str
    name: str
    notes: Optional[str]
    saved_at: datetime
    # When returned from history endpoints, include the related scan and findings.
    # This prevents the frontend from making multiple follow-up requests that can fail
    # when a guest scan is converted into an authenticated saved scan.
    scan: Optional[ScanDetailResponse] = None

    model_config = ConfigDict(from_attributes=True)
