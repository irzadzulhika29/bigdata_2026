# ingestion/config.py
# CONFIG.PY - Konfigurasi Sentral Pipeline
# Semua alamat dan kredensial service didefinisikan di sini

import os

# Konfigurasi Direktori
# Lokasi folder tempat file CSV disimpan di dalam container Jupyter
TARGET_DIR = os.environ.get("DATA_DIR", "/home/jovyan/work/data/dataset")

# Konfigurasi PostgreSQL
# Alamat dan kredensial untuk koneksi ke database PostgreSQL
_pg_host = os.environ.get("POSTGRES_HOST", "postgres")
_pg_db   = os.environ.get("POSTGRES_DB", "odoo_erp")

# URL koneksi JDBC untuk Spark
DB_URL = f"jdbc:postgresql://{_pg_host}:5432/{_pg_db}"

# Kredensial login PostgreSQL
DB_PROPERTIES = {
    "user":     os.environ.get("POSTGRES_USER", "admin"),
    "password": os.environ.get("POSTGRES_PASSWORD", "adminpassword"),
    "driver":   "org.postgresql.Driver",
}

# Konfigurasi MinIO (S3)
# Alamat dan kredensial untuk koneksi ke MinIO (tempat simpan data Bronze/Silver/Gold)
MINIO_ENDPOINT   = os.environ.get("MINIO_ENDPOINT", "http://minio:9000")
MINIO_ACCESS_KEY = os.environ.get("MINIO_ROOT_USER", "minioadmin")
MINIO_SECRET_KEY = os.environ.get("MINIO_ROOT_PASSWORD", "minioadmin")