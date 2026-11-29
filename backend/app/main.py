
from fastapi import FastAPI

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
