from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from prometheus_fastapi_instrumentator import Instrumentator

from app.config import settings
from app.routers.auth import router as auth_router
from app.routers.monitors import router as monitors_router
from app.routers.workspace import router as workspace_router
from app.routers.incidents import router as incidents_router
from app.routers.alert_channels import router as alert_channels_router
from app.routers.public_status import router as public_status_router
from app.routers.dashboard import router as dashboard_router

is_production = settings.ENV == "production"

app = FastAPI(
    title="PulseBoard",
    docs_url=None if is_production else "/docs",
    redoc_url=None if is_production else "/redoc",
    openapi_url=None if is_production else "/openapi.json",
)

Instrumentator().instrument(app).expose(
    app,
    endpoint="/metrics",
    include_in_schema=False,
)

allowed_origins = [
    origin.strip()
    for origin in settings.CORS_ORIGINS.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=[
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS",
    ],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-Workspace-ID",
    ],
)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = (
        "strict-origin-when-cross-origin"
    )
    response.headers["Permissions-Policy"] = (
        "camera=(), microphone=(), geolocation=()"
    )
    return response


app.include_router(auth_router)
app.include_router(monitors_router)
app.include_router(workspace_router)
app.include_router(incidents_router)
app.include_router(alert_channels_router)
app.include_router(public_status_router)
app.include_router(dashboard_router)


@app.get("/health")
def health_check():
    return {"status": "ok"}


frontend_dist = (
    Path(__file__).resolve().parent.parent / "frontend" / "dist"
)

if frontend_dist.is_dir():
    frontend_root = frontend_dist.resolve()
    frontend_index = frontend_root / "index.html"

    @app.get("/", include_in_schema=False)
    def serve_frontend_root():
        return RedirectResponse(url="/app", status_code=307)

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend(full_path: str):
        requested_file = (frontend_root / full_path).resolve()

        if (
            requested_file != frontend_root
            and frontend_root not in requested_file.parents
        ):
            raise HTTPException(status_code=404, detail="Not Found")

        if requested_file.is_file():
            return FileResponse(requested_file)

        if Path(full_path).suffix:
            raise HTTPException(status_code=404, detail="Not Found")

        return FileResponse(frontend_index)
