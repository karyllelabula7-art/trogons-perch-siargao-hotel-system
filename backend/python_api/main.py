import hashlib
import hmac
import json
import logging
import os
import re
import time
from typing import Any

import bcrypt
import httpx
import mysql.connector
from fastapi.exceptions import RequestValidationError
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mysql.connector import Error, IntegrityError
from pydantic import BaseModel, Field, field_validator, model_validator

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
    allow_credentials=True,
    allow_methods=["GET", "POST"],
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


class RegisterPayload(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=180)
    phone: str = Field(default="", max_length=30)
    password: str = Field(min_length=8)
    confirm_password: str = Field(min_length=1)

    @field_validator("first_name", "last_name", "email", "phone", mode="before")
    @classmethod
    def trim_text_fields(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        value = value.lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Please enter a valid email address.")
        return value

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        if value and not re.fullmatch(r"[\+0-9\s\-()]{7,20}", value):
            raise ValueError("Please enter a valid phone number.")
        return value

    @model_validator(mode="after")
    def validate_password_confirmation(self) -> "RegisterPayload":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class LoginPayload(BaseModel):
    email: str = Field(min_length=3, max_length=180)
    password: str = Field(min_length=1)
    remember: bool = False

    @field_validator("email", mode="before")
    @classmethod
    def trim_email(cls, value: Any) -> Any:
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Please enter a valid email address.")
        return value


@app.exception_handler(RequestValidationError)
async def validation_error_response(
    request: Request, exception: RequestValidationError
) -> JSONResponse:
    errors = exception.errors()
    message = str(errors[0]["msg"]) if errors else "Please check the submitted fields."
    return JSONResponse(
        status_code=422,
        content={"success": False, "message": message},
    )


@app.exception_handler(HTTPException)
async def api_error_response(request: Request, exception: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exception.status_code,
        headers=exception.headers,
        content={"success": False, "message": str(exception.detail)},
    )


def php_bridge_cookie_header(
    request: Request, session_context: dict[str, Any] | None = None
) -> str:
    session_name = os.getenv("PHP_SESSION_COOKIE_NAME", "PHPSESSID")
    session_id = (
        session_context.get("session_id")
        if session_context is not None
        else request.cookies.get(session_name)
    )
    cookies = []
    if isinstance(session_id, str) and re.fullmatch(r"[A-Za-z0-9,-]{1,256}", session_id):
        cookies.append(f"{session_name}={session_id}")
    remember_token = request.cookies.get("remember_token")
    if isinstance(remember_token, str) and re.fullmatch(
        r"[a-f0-9]{32}:[a-f0-9]{64}", remember_token
    ):
        cookies.append(f"remember_token={remember_token}")
    return "; ".join(cookies)


async def call_php_session_bridge(
    request: Request,
    payload: dict[str, Any],
    session_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    secret = os.getenv("AUTH_BRIDGE_SECRET", "")
    base_url = os.getenv(
        "PHP_APP_BASE_URL",
        "http://host.docker.internal/trogons-perch-booking-system",
    ).rstrip("/")
    if not re.fullmatch(r"[a-f0-9]{64}", secret):
        raise HTTPException(
            status_code=503,
            detail="Authentication is not configured on this local server.",
        )

    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
    timestamp = str(int(time.time()))
    signature = hmac_signature(secret, timestamp, body)
    headers = {
        "Content-Type": "application/json",
        "X-TP-Bridge-Timestamp": timestamp,
        "X-TP-Bridge-Signature": signature,
    }
    cookie_header = php_bridge_cookie_header(request, session_context)
    if cookie_header:
        headers["Cookie"] = cookie_header

    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
            bridge_response = await client.post(
                f"{base_url}/backend/api/auth/python-session-bridge.php",
                content=body,
                headers=headers,
            )
    except httpx.RequestError as exc:
        logger.exception("Could not reach the PHP session bridge")
        raise HTTPException(
            status_code=503,
            detail="The PHP session service is unavailable. Check that XAMPP Apache is running.",
        ) from exc

    try:
        bridge_result = bridge_response.json()
    except ValueError as exc:
        logger.error(
            "PHP session bridge returned a non-JSON response (HTTP %s)",
            bridge_response.status_code,
        )
        raise HTTPException(
            status_code=503,
            detail="The PHP session service returned an invalid response.",
        ) from exc

    if not bridge_response.is_success or not bridge_result.get("success"):
        raise HTTPException(
            status_code=bridge_response.status_code,
            detail=bridge_result.get("message", "The authentication request could not be completed."),
        )
    return bridge_result


def hmac_signature(secret: str, timestamp: str, body: bytes) -> str:
    return hmac.new(
        bytes.fromhex(secret),
        timestamp.encode() + b"\n" + body,
        hashlib.sha256,
    ).hexdigest()


def set_php_session_cookies(
    response: Response,
    bridge_result: dict[str, Any],
    request: Request,
    remember: bool = False,
) -> None:
    session_name = bridge_result.get("session_name")
    session_id = bridge_result.get("session_id")
    if (
        not isinstance(session_name, str)
        or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", session_name)
        or not isinstance(session_id, str)
        or not re.fullmatch(r"[A-Za-z0-9,-]{1,256}", session_id)
    ):
        raise HTTPException(
            status_code=503, detail="The PHP session could not be established."
        )
    secure = request.url.scheme == "https"
    response.set_cookie(
        session_name,
        session_id,
        path="/",
        secure=secure,
        httponly=True,
        samesite="lax",
    )
    remember_token = bridge_result.get("remember_token")
    if remember and (
        not isinstance(remember_token, str)
        or not re.fullmatch(r"[a-f0-9]{32}:[a-f0-9]{64}", remember_token)
    ):
        raise HTTPException(
            status_code=503, detail="The persistent sign-in could not be saved."
        )
    if remember:
        response.set_cookie(
            "remember_token",
            remember_token,
            max_age=30 * 24 * 60 * 60,
            path="/",
            secure=secure,
            httponly=True,
            samesite="lax",
        )
    elif not remember:
        response.delete_cookie(
            "remember_token",
            path="/",
            secure=secure,
            httponly=True,
            samesite="lax",
        )


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8")[:72], password_hash.encode("ascii"))
    except (ValueError, TypeError, UnicodeEncodeError):
        return False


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


def fetch_menu_items() -> list[dict[str, Any]]:
    connection = None
    cursor = None
    try:
        connection = get_database_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT category, name, description, display_price AS price,
                order_option, image_key AS image, tag
            FROM menu_catalog_items
            WHERE is_active = 1
            ORDER BY category, name, id
            """
        )
        items = cursor.fetchall()
        for item in items:
            match = re.fullmatch(r"PHP\s+([0-9,]+)", item["price"])
            if match:
                item["price"] = f"₱{match.group(1)}"
            item["order_option"] = item["order_option"] or ""
        return items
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


@app.get("/api/public/menu-catalog")
def public_menu_catalog() -> dict[str, Any]:
    try:
        items = fetch_menu_items()
    except (Error, KeyError, ValueError) as exc:
        logger.exception("Public menu catalog query failed")
        raise HTTPException(
            status_code=503, detail="The menu catalog is temporarily unavailable."
        ) from exc
    return {"success": True, "items": items}


@app.post("/api/auth/register", status_code=201)
async def register(
    payload: RegisterPayload, request: Request, response: Response
) -> dict[str, Any]:
    client_ip = request.client.host if request.client else "unknown"
    context = await call_php_session_bridge(
        request,
        {"action": "registration-context", "email": payload.email, "client_ip": client_ip},
    )
    connection = None
    cursor = None
    try:
        connection = get_database_connection()
        cursor = connection.cursor()
        cursor.execute(
            "SELECT id FROM users WHERE email = %s LIMIT 1",
            (payload.email,),
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists. Please sign in instead.",
            )

        password_hash = bcrypt.hashpw(
            payload.password.encode("utf-8")[:72], bcrypt.gensalt(rounds=12)
        ).decode("ascii")
        verified_at_expression = (
            "UTC_TIMESTAMP()" if context.get("email_verified") else "NULL"
        )
        cursor.execute(
            f"""
            INSERT INTO users
                (first_name, last_name, email, email_verified_at, phone, password_hash, role)
            VALUES (%s, %s, %s, {verified_at_expression}, %s, %s, 'guest')
            """,
            (
                payload.first_name,
                payload.last_name,
                payload.email,
                payload.phone or None,
                password_hash,
            ),
        )
        user_id = cursor.lastrowid
        connection.commit()
    except IntegrityError as exc:
        if connection is not None:
            connection.rollback()
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists. Please sign in instead.",
        ) from exc
    except HTTPException:
        if connection is not None:
            connection.rollback()
        raise
    except (Error, KeyError, ValueError) as exc:
        if connection is not None:
            connection.rollback()
        logger.exception("Python API registration failed")
        raise HTTPException(
            status_code=503, detail="Registration is temporarily unavailable."
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()

    try:
        session_result = await call_php_session_bridge(
            request,
            {
                "action": "registration-created",
                "user_id": int(user_id),
                "email": payload.email,
            },
            context,
        )
    except HTTPException as exc:
        logger.error(
            "Account %s was created but its PHP session could not be initialized",
            user_id,
        )
        raise HTTPException(
            status_code=503,
            detail="The account was created, but session setup failed. Please sign in again after checking the PHP service.",
        ) from exc

    set_php_session_cookies(response, session_result, request)
    return {
        "success": True,
        "message": session_result["message"],
        "email_verification_required": session_result["email_verification_required"],
        "redirect": session_result["redirect"],
        "csrf_token": session_result["csrf_token"],
    }


@app.post("/api/auth/login")
async def login(
    payload: LoginPayload, request: Request, response: Response
) -> dict[str, Any]:
    client_ip = request.client.host if request.client else "unknown"
    context = await call_php_session_bridge(
        request,
        {
            "action": "login-rate-limit",
            "email": payload.email,
            "client_ip": client_ip,
        },
    )

    connection = None
    cursor = None
    try:
        connection = get_database_connection()
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT id, first_name, last_name, email, email_verified_at,
                phone, password_hash, role, is_active
            FROM users
            WHERE email = %s
            LIMIT 1
            """,
            (payload.email,),
        )
        user = cursor.fetchone()
    except (Error, KeyError, ValueError) as exc:
        logger.exception("Python API login lookup failed")
        raise HTTPException(
            status_code=503, detail="Sign-in is temporarily unavailable."
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()

    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password. Please try again.",
        )
    if not user["is_active"]:
        raise HTTPException(
            status_code=403,
            detail="Your account has been suspended. Please contact support.",
        )
    if user["role"] == "guest" and user["email_verified_at"] is None:
        raise HTTPException(
            status_code=403,
            detail="Please verify your email before signing in. Return to the homepage to request a verification code.",
        )

    session_result = await call_php_session_bridge(
        request,
        {
            "action": "login-created",
            "user_id": int(user["id"]),
            "remember": payload.remember,
        },
        context,
    )
    set_php_session_cookies(response, session_result, request, payload.remember)
    redirect = (
        "../../../pages/admin/dashboard/dashboard.html"
        if user["role"] == "admin"
        else "../../../index.html"
    )
    return {
        "success": True,
        "message": f"Welcome back, {user['first_name']}!",
        "redirect": redirect,
        "user": {
            "id": int(user["id"]),
            "first_name": user["first_name"],
            "last_name": user["last_name"],
            "email": user["email"],
            "role": user["role"],
        },
        "csrf_token": session_result["csrf_token"],
    }
