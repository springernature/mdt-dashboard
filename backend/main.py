import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from cloud_run import get_auth_identity, get_job_statuses, invalidate_cache

app = FastAPI(title="Cloud Run Job Monitor")

# CORS for local development (React dev server on port 3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/api/auth/identity")
def auth_identity():
    return get_auth_identity()


@app.get("/api/jobs/status")
def jobs_status():
    """Return the latest execution status for all monitored Cloud Run jobs."""
    return get_job_statuses()


@app.post("/api/cache/invalidate")
def cache_invalidate():
    """Force-clear the in-memory cache."""
    invalidate_cache()
    return {"message": "Cache invalidated"}


# Serve React static build if it exists
# In Docker, main.py is at /app/main.py and build is at /app/frontend/build
frontend_build = Path(__file__).parent / "frontend" / "build"
if frontend_build.exists():
    app.mount("/static", StaticFiles(directory=frontend_build / "static"), name="static")

    @app.get("/{full_path:path}")
    def serve_react(full_path: str):
        """Serve React app for all non-API routes (SPA fallback)."""
        file_path = frontend_build / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(frontend_build / "index.html")
