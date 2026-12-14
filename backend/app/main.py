
from fastapi import FastAPI, HTTPException
from sqlalchemy.exc import SQLAlchemyError
from app.api.auth import router as auth_router

from app.core.database import check_database_connection
from app.api.auth_sessions import router as auth_sessions_router

from app.api.documents import (
    router as documents_router,
    DocumentUploadLimitMiddleware,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from app.api.onboarding import router as onboarding_router
from app.api.profile import router as profile_router
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.tenders import router as tenders_router
from app.api.quotations import router as quotations_router

from app.api.extractions import router as extractions_router

app = FastAPI(
    title="FairTender AI API",
    description=(
        "Privacy-preserving procurement and "
        "verifiable supplier selection platform."
    ),
    version="0.1.0"
)
app.add_middleware(DocumentUploadLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.FRONTEND_URL.rstrip("/")
    ],
    allow_credentials=False,
    allow_methods=[
        "GET",
        "POST",
        "PATCH",
        "OPTIONS",
    ],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-Organization-ID",
    ],
    max_age=600,
)



app.include_router(auth_router)

app.include_router(onboarding_router)

app.include_router(auth_sessions_router)
app.include_router(profile_router)
app.include_router(quotations_router)
app.include_router(documents_router)
app.include_router(extractions_router)
app.include_router(tenders_router)

from app.api.lifecycle import router as lifecycle_router
app.include_router(lifecycle_router)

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
@app.exception_handler(RequestValidationError)
async def validation_error_handler(request, exc):

    return JSONResponse(
        status_code=422,
        content={
            "detail": "Invalid request data."
        },
        headers={
            "Cache-Control": "no-store"
        },
    )
