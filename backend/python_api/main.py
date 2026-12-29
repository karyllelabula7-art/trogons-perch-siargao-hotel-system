import logging
import os
from typing import Any

import mysql.connector
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from mysql.connector import Error

logger = logging.getLogger("trogons.python_api")

app = FastAPI(title="Trogon's Perch API", version="1.0.0")

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS", "http://localhost,http://127.0.0.1"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Content-Type"],
)

ACCOMMODATIONS_QUERY = """
    SELECT
        t.id,
        t.slug,
        t.name,
        t.category,
        t.description,
        t.max_guests,
        t.cover_image,
        t.display_on_home,
        (
            SELECT MIN(n.amount_pesos)
            FROM nightly_rates AS n
            WHERE n.accommodation_type_id = t.id
                AND n.is_active = 1
                AND n.stay_date >= CURRENT_DATE()
        ) AS starting_rate_pesos,
        COUNT(u.id) AS active_units
    FROM accommodation_types AS t
    LEFT JOIN accommodation_units AS u
        ON u.accommodation_type_id = t.id
        AND u.status = 'active'
    WHERE t.status = 'published'
    GROUP BY t.id
    ORDER BY t.name
"""


def get_database_connection() -> Any:
    return mysql.connector.connect(
        host=os.environ["DB_HOST"],
        port=int(os.environ.get("DB_PORT", "3306")),
        database=os.environ["DB_NAME"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        connection_timeout=5,
    )


def fetch_accommodations() -> list[dict[str, Any]]:
    connection = None
    cursor = None
    try:
        connection = get_database_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute(ACCOMMODATIONS_QUERY)
        rows = cursor.fetchall()
        return [
            {
                "id": int(row["id"]),
                "slug": row["slug"],
                "name": row["name"],
                "category": row["category"],
                "description": row["description"],
                "max_guests": int(row["max_guests"]),
                "cover_image": row["cover_image"],
                "display_on_home": bool(row["display_on_home"]),
                "starting_rate_pesos": (
                    None
                    if row["starting_rate_pesos"] is None
                    else int(row["starting_rate_pesos"])
                ),
                "active_units": int(row["active_units"]),
            }
            for row in rows
        ]
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/db")
def database_health() -> dict[str, str]:
    connection = None
    cursor = None
    try:
        connection = get_database_connection()
        cursor = connection.cursor()
        cursor.execute("SELECT 1")
        cursor.fetchone()
        return {"status": "ok", "database": "connected"}
    except (Error, KeyError, ValueError) as exc:
        logger.exception("Python API database health check failed")
        raise HTTPException(
            status_code=503, detail="Database connection is unavailable."
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()


@app.get("/api/public/accommodations")
def public_accommodations() -> dict[str, Any]:
    try:
        accommodations = fetch_accommodations()
    except (Error, KeyError, ValueError) as exc:
        logger.exception("Public accommodations query failed")
        raise HTTPException(
            status_code=503, detail="Accommodations are temporarily unavailable."
        ) from exc
    return {"success": True, "accommodations": accommodations}
