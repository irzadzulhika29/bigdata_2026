# Repository Guidelines

## Project Structure & Module Organization

This repository contains a Dockerized big data pipeline and stakeholder dashboard. Core orchestration lives in `docker-compose.yml`, which starts PostgreSQL, a seed container, MinIO, Spark master/worker, Jupyter, and the FastAPI dashboard. Dashboard code is under `dashboard/app`: API routes in `main.py`, data access in `data.py`, settings in `config.py`, and browser assets in `static/`. Notebook workflows are in `notebooks/`, with ingestion helpers in `notebooks/ingestion/` and presentation notes in `notebooks/docs/`. Seed SQL and shell scripts live in `init-sql/`. Local datasets belong in `data/dataset/`; large runtime data such as `postgres_data/`, generated checkpoints, and jars are intentionally ignored.

## Build, Test, and Development Commands

- `docker compose up -d`: start the full pipeline stack.
- `docker compose up -d --build dashboard`: rebuild and run the FastAPI dashboard at `http://localhost:8100`.
- `docker compose logs -f dashboard`: inspect dashboard API errors.
- `docker logs bigdata-db-seed`: check PostgreSQL seed status before debugging notebook table errors.
- `docker compose ps`: verify container health and dependency state.

The dashboard expects MinIO buckets `silver` and `gold` to contain Parquet outputs such as `silver/integrated_sales`, `gold/rfm_segments`, and `gold/churn_predictions`.

## Coding Style & Naming Conventions

Use Python 3 style with 4-space indentation, type hints where practical, and small focused functions. Keep FastAPI endpoints named by resource, for example `dashboard_overview` and `dashboard_churn`. Keep notebook names ordered by pipeline step, such as `01_main_ingestion.ipynb` and `03_analysis_rfm_gold.ipynb`. Shell scripts must use LF line endings; `.gitattributes` enforces `*.sh text eol=lf`.

## Testing Guidelines

There is no dedicated test suite yet. Validate changes with targeted runtime checks: call `/health`, then relevant `/api/dashboard/...` endpoints after the stack is up. For pipeline changes, rerun the affected notebook stage and confirm expected tables or Parquet paths exist. For seed changes, recreate or rerun `postgres-seed` and inspect logs for a successful seed or an intentional skip message.

## Commit & Pull Request Guidelines

Recent history uses short imperative or descriptive subjects, for example `Add RFM Customer Segmentation Notebook and Visualizations` and `bronze layer ingestion pipeline`. Keep commits focused on one pipeline, dashboard, or documentation change. Pull requests should describe the changed data layer, commands run, affected endpoints/notebooks, and include screenshots when dashboard UI changes are visible.

## Security & Configuration Tips

Copy `.env.example` to `.env` for local overrides. Do not commit `.env`, `postgres_data/`, downloaded datasets, generated checkpoints, or large jars. Keep credentials configurable through Compose environment variables rather than hardcoding them in notebooks or dashboard code.
