from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .data import DashboardRepository, STATIC_DIR


settings = get_settings()
repository = DashboardRepository(settings)

app = FastAPI(title="Sales + ML Dashboard API", version="1.0.0")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.get("/api/dashboard/periods")
def dashboard_periods() -> list[str]:
    return repository.get_available_periods()


@app.get("/api/dashboard/overview")
def dashboard_overview(period: str = Query(..., description="analysis_window, contoh 2024-2025")) -> dict:
    return repository.get_overview(period)


@app.get("/api/dashboard/sales/yearly")
def dashboard_sales_yearly() -> list[dict]:
    return repository.get_yearly_sales()


@app.get("/api/dashboard/products/top")
def dashboard_top_products(
    period: str = Query(..., description="analysis_window, contoh 2024-2025"),
    limit: int = Query(10, ge=1, le=25),
) -> list[dict]:
    return repository.get_top_products(period, limit)


@app.get("/api/dashboard/performance")
def dashboard_category_brand_performance(
    period: str = Query(..., description="analysis_window, contoh 2024-2025"),
    limit: int = Query(5, ge=1, le=10),
) -> dict:
    return repository.get_category_brand_performance(period, limit)


@app.get("/api/dashboard/stores")
def dashboard_store_revenue(
    period: str = Query(..., description="analysis_window, contoh 2024-2025"),
) -> dict:
    return repository.get_store_revenue(period)


@app.get("/api/dashboard/rfm")
def dashboard_rfm(period: str = Query(..., description="analysis_window, contoh 2024-2025")) -> dict:
    return repository.get_rfm_summary(period)


@app.get("/api/dashboard/churn")
def dashboard_churn(period: str = Query(..., description="analysis_window, contoh 2024-2025")) -> dict:
    return repository.get_churn_summary(period)


@app.get("/")
def index() -> FileResponse:
    return FileResponse(Path(STATIC_DIR / "index.html"))
