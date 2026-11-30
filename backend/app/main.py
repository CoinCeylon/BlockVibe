
from fastapi import FastAPI, HTTPException
from sqlalchemy.exc import SQLAlchemyError

from app.core.database import check_database_connection


app = FastAPI(
    title="FairTender AI API",
    description=(
        "Privacy-preserving procurement and "
        "verifiable supplier selection platform."
    ),
    version="0.1.0"
)


@app.get("/")
def root():
    return {
        "project": "FairTender AI",
        "message": "Welcome to FairTender AI Backend",
        "version": "0.1.0"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "FairTender AI Backend"
    }


@app.get("/health/db")
def database_health_check():
    try:
        if check_database_connection():
            return {
                "status": "healthy",
                "database": "PostgreSQL",
                "provider": "Supabase",
                "connection": "successful"
            }

    except SQLAlchemyError:
        pass

    raise HTTPException(
        status_code=503,
        detail="Database connection unavailable"
    )
