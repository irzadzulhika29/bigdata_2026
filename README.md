# Sales + ML Dashboard V1

Repo ini sekarang punya service dashboard stakeholder berbasis FastAPI + DuckDB yang membaca Parquet dari MinIO dan menyajikan single-page UI di satu port.

## Service baru

- `dashboard`: FastAPI app untuk serve static dashboard dan endpoint JSON
- Port default: `http://localhost:8100`

## Endpoint utama

- `GET /api/dashboard/periods`
- `GET /api/dashboard/overview?period=2024-2025`
- `GET /api/dashboard/sales/yearly`
- `GET /api/dashboard/products/top?period=2024-2025&limit=10`
- `GET /api/dashboard/rfm?period=2024-2025`
- `GET /api/dashboard/churn?period=2024-2025`

## Jalankan stack

```powershell
docker compose up -d --build dashboard
```

Dashboard mengandalkan bucket MinIO `silver` dan `gold` yang sudah berisi hasil pipeline Parquet:

- `silver/integrated_sales`
- `gold/rfm_segments`
- `gold/churn_predictions`
