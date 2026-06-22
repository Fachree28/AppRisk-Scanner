from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.routes import auth, history, scans
from app.core.config import settings
from app.db.models import Base
from app.db.session import engine, get_db


# Local convenience only. Hosted production should set AUTO_CREATE_TABLES=false
# and run Alembic migrations before the application starts.
if settings.AUTO_CREATE_TABLES:
    Base.metadata.create_all(bind=engine)

Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.PROJECT_VERSION,
    description=(
        "Static-only early risk detection API. It does not execute uploaded files "
        "and does not claim that a file is certainly safe or malware."
    ),
)

if settings.TRUSTED_HOSTS and settings.TRUSTED_HOSTS != ["*"]:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.TRUSTED_HOSTS)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Guest-Session-ID"],
)

app.include_router(auth.router)
app.include_router(scans.router)
app.include_router(history.router)


@app.get("/")
def root():
    return {
        "name": settings.PROJECT_NAME,
        "version": settings.PROJECT_VERSION,
        "docs": "/docs",
    }


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    """Health check used by hosting platforms to verify API and DB connectivity."""
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
