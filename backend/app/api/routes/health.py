from fastapi import APIRouter, HTTPException

from app.db.check import check_database_connection

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "uniflow-api"}


@router.get("/health/db")
def database_health_check() -> dict[str, str]:
    try:
        check_database_connection()
        return {"status": "ok", "database": "connected"}
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed",
        ) from exc
