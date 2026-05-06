#!/bin/sh

# Script pengisian data customer
# Membaca customers.csv lalu memasukkannya ke tabel customers di PostgreSQL

set -eu

SEED_FILE="/seed-data/customers.csv"
ADMIN_DB="postgres"

echo "Menunggu PostgreSQL siap..."
until pg_isready -h postgres -p 5432 -U "$POSTGRES_USER" -d "$ADMIN_DB" >/dev/null 2>&1; do
  sleep 2
done

if [ ! -f "$SEED_FILE" ]; then
  echo "WARNING: File dataset '$SEED_FILE' belum tersedia."
  echo "Lewati proses seed otomatis. Dataset bisa diunduh dulu lewat notebook/downloader."
  exit 0
fi

echo "Memastikan database '$POSTGRES_DB' tersedia..."
db_exists="$(psql -h postgres -U "$POSTGRES_USER" -d "$ADMIN_DB" -tAc "SELECT 1 FROM pg_database WHERE datname = '$POSTGRES_DB';")"

if [ "$db_exists" != "1" ]; then
  psql -h postgres -U "$POSTGRES_USER" -d "$ADMIN_DB" -c "CREATE DATABASE \"$POSTGRES_DB\";"
fi

psql -h postgres -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
CREATE TABLE IF NOT EXISTS customers (
    customer_id INTEGER PRIMARY KEY,
    created_at DATE,
    first_name TEXT,
    last_name TEXT,
    email TEXT,
    phone TEXT,
    email_opt_in INTEGER,
    sms_opt_in INTEGER,
    call_opt_in INTEGER
);
SQL

row_count="$(psql -h postgres -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT COUNT(*) FROM customers;")"

if [ "$row_count" = "0" ]; then
  echo "Memuat customers.csv ke PostgreSQL..."
  psql -h postgres -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\copy customers (customer_id, created_at, first_name, last_name, email, phone, email_opt_in, sms_opt_in, call_opt_in) FROM '$SEED_FILE' WITH (FORMAT csv, HEADER true)"
  echo "Seed customers selesai."
else
  echo "Tabel customers sudah berisi $row_count baris. Seed dilewati."
fi
