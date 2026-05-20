# Big Data Pipeline & Stakeholder Dashboard

Dockerized big data pipeline dengan medallion architecture (Bronze → Silver → Gold) dan stakeholder dashboard berbasis FastAPI + DuckDB untuk analisis sales, RFM segmentation, dan churn prediction.

## Arsitektur

- **PostgreSQL**: Database ERP/Odoo untuk data customers
- **MinIO**: Object storage untuk Bronze/Silver/Gold layer (pengganti HDFS)
- **Spark Cluster**: Master + Worker untuk distributed processing
- **Jupyter**: Notebook environment untuk pipeline development
- **FastAPI Dashboard**: Single-page UI + JSON API untuk stakeholder

## Quick Start

```powershell
# Start full stack
docker compose up -d

# Rebuild dashboard only
docker compose up -d --build dashboard

# Check logs
docker compose logs -f dashboard
docker logs bigdata-db-seed
```

## Services & Ports

| Service | Port | URL |
|---------|------|-----|
| Dashboard | 8100 | http://localhost:8100 |
| Jupyter | 8888 | http://localhost:8888/?token=bigdata2026 |
| MinIO Console | 9001 | http://localhost:9001 |
| Spark Master UI | 8080 | http://localhost:8080 |
| PostgreSQL | 5432 | localhost:5432 |

## Dashboard API Endpoints

- `GET /health` - Health check
- `GET /api/dashboard/periods` - Available analysis periods
- `GET /api/dashboard/overview?period=2024-2025` - Overview metrics
- `GET /api/dashboard/sales/yearly` - Yearly sales trend
- `GET /api/dashboard/products/top?period=2024-2025&limit=10` - Top products
- `GET /api/dashboard/performance?period=2024-2025&limit=5` - Category & brand performance
- `GET /api/dashboard/stores?period=2024-2025` - Store revenue breakdown
- `GET /api/dashboard/rfm?period=2024-2025` - RFM segmentation summary
- `GET /api/dashboard/churn?period=2024-2025` - Churn prediction summary

## Pipeline Notebooks

1. `01_main_ingestion.ipynb` - Bronze layer: ingest dari PostgreSQL ke MinIO
2. `02_processing_silver.ipynb` - Silver layer: data cleaning & integration
3. `03_analysis_rfm_gold.ipynb` - Gold layer: RFM customer segmentation
4. `03_analysis_churn_gold.ipynb` - Gold layer: Churn prediction model

## Data Flow

```
PostgreSQL (ERP) 
  → Bronze (raw Parquet di MinIO)
  → Silver (integrated_sales)
  → Gold (rfm_segments, churn_predictions)
  → Dashboard (DuckDB query via FastAPI)
```

## Configuration

Copy `.env.example` ke `.env` untuk override default values. Key variables:

- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`
- `JUPYTER_TOKEN`
- `DASHBOARD_PORT`

## Development

Dashboard code: `dashboard/app/`
- `main.py` - FastAPI routes
- `data.py` - DuckDB repository layer
- `config.py` - Settings management
- `static/` - Frontend assets

Seed scripts: `init-sql/`
- `init.sql` - PostgreSQL schema
- `seed_customers.sh` - Customer data seeding

## Troubleshooting

- **Dashboard shows no data**: Ensure MinIO buckets `silver` and `gold` contain expected Parquet files
- **Notebook can't find tables**: Check `docker logs bigdata-db-seed` for successful seed
- **Container won't start**: Run `docker compose ps` to verify dependencies are healthy
