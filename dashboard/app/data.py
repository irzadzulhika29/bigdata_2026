from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import duckdb
from fastapi import HTTPException

from .config import Settings, get_settings


def _normalize(value: Any) -> Any:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


class DashboardRepository:
    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def _connect(self) -> duckdb.DuckDBPyConnection:
        connection = duckdb.connect(database=":memory:")
        connection.execute("INSTALL httpfs;")
        connection.execute("LOAD httpfs;")
        connection.execute("SET s3_url_style='path';")
        connection.execute("SET s3_use_ssl=false;")
        connection.execute("SET s3_region = ?;", [self.settings.duckdb_s3_region])
        connection.execute("SET s3_endpoint = ?;", [self.settings.minio_endpoint.replace("http://", "").replace("https://", "")])
        connection.execute("SET s3_access_key_id = ?;", [self.settings.minio_access_key])
        connection.execute("SET s3_secret_access_key = ?;", [self.settings.minio_secret_key])
        return connection

    def _query_rows(self, sql: str, params: list[Any] | None = None) -> list[dict[str, Any]]:
        connection = self._connect()
        try:
            result = connection.execute(sql, params or [])
            columns = [item[0] for item in result.description]
            return [
                {column: _normalize(value) for column, value in zip(columns, row)}
                for row in result.fetchall()
            ]
        except duckdb.Error as exc:
            raise HTTPException(
                status_code=503,
                detail=f"Query DuckDB ke MinIO gagal: {exc}",
            ) from exc
        finally:
            connection.close()

    def _query_one(self, sql: str, params: list[Any] | None = None) -> dict[str, Any]:
        rows = self._query_rows(sql, params)
        if not rows:
            raise HTTPException(status_code=404, detail="Data tidak ditemukan untuk query yang diminta.")
        return rows[0]

    def get_available_periods(self) -> list[str]:
        rows = self._query_rows(
            f"""
            SELECT DISTINCT analysis_window
            FROM read_parquet('{self.settings.gold_rfm_glob}', hive_partitioning = true)
            WHERE analysis_window IS NOT NULL
            ORDER BY analysis_window DESC
            """
        )
        periods = [row["analysis_window"] for row in rows]
        if not periods:
            raise HTTPException(status_code=503, detail="Belum ada data analysis_window pada gold/rfm_segments.")
        return periods

    def validate_period(self, period: str) -> tuple[str, int, int]:
        periods = self.get_available_periods()
        if period not in periods:
            raise HTTPException(
                status_code=400,
                detail=f"Period '{period}' tidak valid. Available periods: {', '.join(periods)}",
            )
        try:
            start_year_text, end_year_text = period.split("-", maxsplit=1)
            start_year = int(start_year_text)
            end_year = int(end_year_text)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Format period '{period}' tidak valid.") from exc
        return period, start_year, end_year

    def get_overview(self, period: str) -> dict[str, Any]:
        period, start_year, end_year = self.validate_period(period)

        sales = self._query_one(
            f"""
            SELECT
                COALESCE(ROUND(SUM(revenue), 2), 0) AS total_revenue,
                COUNT(DISTINCT invoice_id) AS total_invoices,
                COUNT(DISTINCT customer_id) AS unique_customers
            FROM read_parquet('{self.settings.silver_sales_glob}', hive_partitioning = true)
            WHERE CAST(year AS INTEGER) IN (?, ?)
            """,
            [start_year, end_year],
        )

        top_segment = self._query_rows(
            f"""
            SELECT segment, COUNT(*) AS customer_count
            FROM read_parquet('{self.settings.gold_rfm_glob}', hive_partitioning = true)
            WHERE analysis_window = ?
            GROUP BY segment
            ORDER BY customer_count DESC, segment ASC
            LIMIT 1
            """,
            [period],
        )

        churn = self._query_one(
            f"""
            SELECT
                ROUND(
                    100.0 * SUM(CASE WHEN predicted_status = 'churn' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0),
                    2
                ) AS churn_rate,
                MAX(reference_date) AS reference_date
            FROM read_parquet('{self.settings.gold_churn_glob}', hive_partitioning = true)
            WHERE analysis_window = ?
            """,
            [period],
        )

        total_invoices = sales["total_invoices"] or 0
        total_revenue = sales["total_revenue"] or 0

        return {
            "period": period,
            "total_revenue": total_revenue,
            "total_invoices": total_invoices,
            "unique_customers": sales["unique_customers"] or 0,
            "avg_order_value": round(total_revenue / total_invoices, 2) if total_invoices else 0,
            "top_segment": top_segment[0]["segment"] if top_segment else None,
            "churn_rate": churn["churn_rate"] or 0,
            "reference_date": churn["reference_date"],
        }

    def get_yearly_sales(self) -> list[dict[str, Any]]:
        rows = self._query_rows(
            f"""
            SELECT
                CAST(year AS INTEGER) AS year,
                COUNT(DISTINCT invoice_id) AS total_invoices,
                ROUND(SUM(revenue), 2) AS total_revenue,
                COUNT(DISTINCT customer_id) AS unique_customers
            FROM read_parquet('{self.settings.silver_sales_glob}', hive_partitioning = true)
            GROUP BY year
            ORDER BY CAST(year AS INTEGER) ASC
            """
        )
        if not rows:
            raise HTTPException(status_code=503, detail="Belum ada data yearly sales pada silver/integrated_sales.")
        return rows

    def get_top_products(self, period: str, limit: int) -> list[dict[str, Any]]:
        _, start_year, end_year = self.validate_period(period)
        return self._query_rows(
            f"""
            SELECT
                product_name,
                ROUND(SUM(revenue), 2) AS total_revenue,
                COUNT(DISTINCT invoice_id) AS invoice_count
            FROM read_parquet('{self.settings.silver_sales_glob}', hive_partitioning = true)
            WHERE CAST(year AS INTEGER) IN (?, ?)
            GROUP BY product_name
            ORDER BY total_revenue DESC, invoice_count DESC, product_name ASC
            LIMIT ?
            """,
            [start_year, end_year, limit],
        )

    def get_category_brand_performance(self, period: str, limit: int = 5) -> dict[str, Any]:
        period, start_year, end_year = self.validate_period(period)

        categories = self._query_rows(
            f"""
            SELECT
                category,
                ROUND(SUM(revenue), 2) AS total_revenue,
                COUNT(DISTINCT invoice_id) AS invoice_count
            FROM read_parquet('{self.settings.silver_sales_glob}', hive_partitioning = true)
            WHERE CAST(year AS INTEGER) IN (?, ?)
              AND category IS NOT NULL
              AND TRIM(category) <> ''
            GROUP BY category
            ORDER BY total_revenue DESC, invoice_count DESC, category ASC
            LIMIT ?
            """,
            [start_year, end_year, limit],
        )

        brands = self._query_rows(
            f"""
            SELECT
                brand,
                ROUND(SUM(revenue), 2) AS total_revenue,
                COUNT(DISTINCT invoice_id) AS invoice_count
            FROM read_parquet('{self.settings.silver_sales_glob}', hive_partitioning = true)
            WHERE CAST(year AS INTEGER) IN (?, ?)
              AND brand IS NOT NULL
              AND TRIM(brand) <> ''
            GROUP BY brand
            ORDER BY total_revenue DESC, invoice_count DESC, brand ASC
            LIMIT ?
            """,
            [start_year, end_year, limit],
        )

        return {
            "period": period,
            "categories": categories,
            "brands": brands,
        }

    def get_store_revenue(self, period: str) -> dict[str, Any]:
        period, start_year, end_year = self.validate_period(period)
        stores = self._query_rows(
            f"""
            SELECT
                store_id,
                ROUND(SUM(revenue), 2) AS total_revenue,
                COUNT(DISTINCT invoice_id) AS invoice_count
            FROM read_parquet('{self.settings.silver_sales_glob}', hive_partitioning = true)
            WHERE CAST(year AS INTEGER) IN (?, ?)
              AND store_id IS NOT NULL
            GROUP BY store_id
            ORDER BY total_revenue DESC, store_id ASC
            """,
            [start_year, end_year],
        )
        return {
            "period": period,
            "stores": stores,
        }

    def get_rfm_summary(self, period: str) -> dict[str, Any]:
        period, _, _ = self.validate_period(period)
        rows = self._query_rows(
            f"""
            SELECT
                segment,
                COUNT(*) AS customer_count,
                ROUND(AVG(recency), 2) AS avg_recency,
                ROUND(AVG(frequency), 2) AS avg_frequency,
                ROUND(AVG(monetary), 2) AS avg_monetary
            FROM read_parquet('{self.settings.gold_rfm_glob}', hive_partitioning = true)
            WHERE analysis_window = ?
            GROUP BY segment
            ORDER BY customer_count DESC, avg_monetary DESC, segment ASC
            """,
            [period],
        )
        if not rows:
            raise HTTPException(status_code=404, detail=f"Data RFM untuk period '{period}' belum tersedia.")

        reference = self._query_one(
            f"""
            SELECT MAX(reference_date) AS reference_date
            FROM read_parquet('{self.settings.gold_rfm_glob}', hive_partitioning = true)
            WHERE analysis_window = ?
            """,
            [period],
        )

        return {
            "period": period,
            "reference_date": reference["reference_date"],
            "segments": rows,
        }

    def get_churn_summary(self, period: str) -> dict[str, Any]:
        period, _, _ = self.validate_period(period)

        status_counts = self._query_rows(
            f"""
            SELECT predicted_status, COUNT(*) AS count
            FROM read_parquet('{self.settings.gold_churn_glob}', hive_partitioning = true)
            WHERE analysis_window = ?
            GROUP BY predicted_status
            ORDER BY count DESC, predicted_status ASC
            """,
            [period],
        )
        if not status_counts:
            raise HTTPException(status_code=404, detail=f"Data churn untuk period '{period}' belum tersedia.")

        metrics = self._query_one(
            f"""
            SELECT
                ROUND(
                    100.0 * SUM(CASE WHEN predicted_status = 'churn' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0),
                    2
                ) AS churn_rate,
                ROUND(AVG(churn_probability), 4) AS avg_churn_probability,
                MAX(reference_date) AS reference_date
            FROM read_parquet('{self.settings.gold_churn_glob}', hive_partitioning = true)
            WHERE analysis_window = ?
            """,
            [period],
        )

        segment_breakdown = self._query_rows(
            f"""
            SELECT segment, COUNT(*) AS count
            FROM read_parquet('{self.settings.gold_churn_glob}', hive_partitioning = true)
            WHERE analysis_window = ? AND predicted_status = 'churn'
            GROUP BY segment
            ORDER BY count DESC, segment ASC
            """,
            [period],
        )

        at_risk = self._query_one(
            f"""
            SELECT COUNT(*) AS at_risk_customers
            FROM read_parquet('{self.settings.gold_churn_glob}', hive_partitioning = true)
            WHERE analysis_window = ? AND churn_probability >= 0.75
            """,
            [period],
        )

        return {
            "period": period,
            "reference_date": metrics["reference_date"],
            "status_counts": status_counts,
            "churn_rate": metrics["churn_rate"] or 0,
            "avg_churn_probability": metrics["avg_churn_probability"] or 0,
            "at_risk_customers": at_risk["at_risk_customers"] or 0,
            "segment_breakdown": segment_breakdown,
        }


STATIC_DIR = Path(__file__).resolve().parent / "static"
