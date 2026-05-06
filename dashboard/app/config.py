import os
from dataclasses import dataclass
from functools import lru_cache


@dataclass(frozen=True)
class Settings:
    minio_endpoint: str = "http://minio:9000"
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"
    minio_bucket_silver: str = "silver"
    minio_bucket_gold: str = "gold"
    dashboard_port: int = 8100
    duckdb_s3_region: str = "us-east-1"

    @property
    def silver_sales_glob(self) -> str:
        return f"s3://{self.minio_bucket_silver}/integrated_sales/**/*.parquet"

    @property
    def gold_rfm_glob(self) -> str:
        return f"s3://{self.minio_bucket_gold}/rfm_segments/**/*.parquet"

    @property
    def gold_churn_glob(self) -> str:
        return f"s3://{self.minio_bucket_gold}/churn_predictions/**/*.parquet"


@lru_cache
def get_settings() -> Settings:
    return Settings(
        minio_endpoint=os.environ.get("MINIO_ENDPOINT", "http://minio:9000"),
        minio_access_key=os.environ.get("MINIO_ACCESS_KEY", "minioadmin"),
        minio_secret_key=os.environ.get("MINIO_SECRET_KEY", "minioadmin"),
        minio_bucket_silver=os.environ.get("MINIO_BUCKET_SILVER", "silver"),
        minio_bucket_gold=os.environ.get("MINIO_BUCKET_GOLD", "gold"),
        dashboard_port=int(os.environ.get("DASHBOARD_PORT", "8100")),
        duckdb_s3_region=os.environ.get("DUCKDB_S3_REGION", "us-east-1"),
    )
