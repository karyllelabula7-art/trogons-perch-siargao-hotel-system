import unittest
from unittest.mock import AsyncMock, patch

import bcrypt
import mysql.connector
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

import main


class FakeCursor:
    def __init__(self, rows):
        self.rows = rows
        self.query = None
        self.parameters = None
        self.closed = False
        self.lastrowid = 17

    def execute(self, query, parameters=None):
        self.query = query
        self.parameters = parameters

    def fetchall(self):
        return self.rows

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def close(self):
        self.closed = True


class FakeConnection:
    def __init__(self, rows):
        self.cursor_instance = FakeCursor(rows)
        self.closed = False
        self.dictionary_cursor = False
        self.committed = False
        self.rolled_back = False

    def cursor(self, dictionary=False):
        self.dictionary_cursor = dictionary
        return self.cursor_instance

    def close(self):
        self.closed = True

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True


class PublicAccommodationsTests(unittest.TestCase):
    def test_endpoint_preserves_response_shape_and_closes_database_resources(self):
        connection = FakeConnection(
            [
                {
                    "id": 4,
                    "slug": "garden-cottage",
                    "name": "Garden Cottage",
                    "category": "Cottage",
                    "description": None,
                    "max_guests": 2,
                    "cover_image": None,
                    "display_on_home": 1,
                    "starting_rate_pesos": None,
                    "active_units": 1,
                }
            ]
        )

        with patch.object(main, "get_database_connection", return_value=connection):
            result = main.public_accommodations()

        self.assertEqual(
            result,
            {
                "success": True,
                "accommodations": [
                    {
                        "id": 4,
                        "slug": "garden-cottage",
                        "name": "Garden Cottage",
                        "category": "Cottage",
                        "description": None,
                        "max_guests": 2,
                        "cover_image": None,
                        "display_on_home": True,
                        "starting_rate_pesos": None,
                        "active_units": 1,
                    }
                ],
            },
        )
        self.assertIn("FROM accommodation_types AS t", connection.cursor_instance.query)
        self.assertTrue(connection.dictionary_cursor)
        self.assertTrue(connection.cursor_instance.closed)
        self.assertTrue(connection.closed)


class AuthenticationApiTests(unittest.TestCase):
    def test_register_creates_account_and_returns_php_session_cookie(self):
        connection = FakeConnection([])
        bridge_results = [
            {"success": True, "session_id": "context-session", "email_verified": False},
            {
                "success": True,
                "session_name": "PHPSESSID",
                "session_id": "registered-session",
                "csrf_token": "",
                "email_verification_required": True,
                "redirect": "../../../index.html",
                "message": "Account created. Verify your email to finish setting it up.",
            },
        ]
        bridge = AsyncMock(side_effect=bridge_results)

        with (
            patch.object(main, "get_database_connection", return_value=connection),
            patch.object(main, "call_php_session_bridge", bridge),
            TestClient(main.app, base_url="http://localhost") as client,
        ):
            response = client.post(
                "/api/auth/register",
                json={
                    "first_name": "Guest",
                    "last_name": "User",
                    "email": "guest@example.com",
                    "password": "sample-password",
                    "confirm_password": "sample-password",
                },
            )

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["email_verification_required"])
        self.assertIn("PHPSESSID=registered-session", response.headers["set-cookie"])
        self.assertEqual(bridge.await_count, 2)
        self.assertTrue(connection.cursor_instance.closed)
        self.assertTrue(connection.closed)
        self.assertTrue(connection.committed)

    def test_login_establishes_a_php_session_after_password_verification(self):
        connection = FakeConnection(
            [
                {
                    "id": 8,
                    "first_name": "Test",
                    "last_name": "Guest",
                    "email": "guest@example.com",
                    "email_verified_at": "2026-01-01 00:00:00",
                    "phone": None,
                    "password_hash": "$2y$12$" + ("a" * 53),
                    "role": "guest",
                    "is_active": 1,
                }
            ]
        )
        bridge = AsyncMock(
            side_effect=[
                {"success": True, "session_id": "context-session"},
                {
                    "success": True,
                    "session_name": "PHPSESSID",
                    "session_id": "logged-in-session",
                    "csrf_token": "csrf-token",
                    "remember_token": None,
                },
            ]
        )

        with (
            patch.object(main, "get_database_connection", return_value=connection),
            patch.object(main, "call_php_session_bridge", bridge),
            patch.object(main, "verify_password", return_value=True),
            TestClient(main.app, base_url="http://localhost") as client,
        ):
            response = client.post(
                "/api/auth/login",
                json={"email": "guest@example.com", "password": "sample-password"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])
        self.assertIn("PHPSESSID=logged-in-session", response.headers["set-cookie"])
        self.assertEqual(bridge.await_count, 2)

    def test_database_error_returns_service_unavailable(self):
        with patch.object(
            main,
            "get_database_connection",
            side_effect=mysql.connector.Error("database unavailable"),
        ):
            with self.assertRaises(HTTPException) as raised:
                main.public_accommodations()

        self.assertEqual(raised.exception.status_code, 503)

    def test_menu_catalog_formats_legacy_prices_and_empty_order_options(self):
        connection = FakeConnection(
            [
                {
                    "category": "breakfast",
                    "name": "Island Breakfast",
                    "description": None,
                    "price": "PHP 1,200",
                    "order_option": None,
                    "image": "island-breakfast",
                    "tag": None,
                }
            ]
        )

        with patch.object(main, "get_database_connection", return_value=connection):
            items = main.fetch_menu_items()

        self.assertEqual(items[0]["price"], "₱1,200")
        self.assertEqual(items[0]["order_option"], "")
        self.assertTrue(connection.cursor_instance.closed)
        self.assertTrue(connection.closed)

    def test_php_bcrypt_hashes_are_accepted_by_fastapi_login(self):
        password = b"sample-password"
        password_hash = bcrypt.hashpw(password, bcrypt.gensalt(rounds=4))
        php_style_hash = b"$2y$" + password_hash[4:]

        self.assertTrue(main.verify_password(password.decode(), php_style_hash.decode()))
        self.assertFalse(main.verify_password("incorrect-password", php_style_hash.decode()))

    def test_registration_rejects_mismatched_password_confirmation(self):
        with self.assertRaises(ValidationError):
            main.RegisterPayload(
                first_name="Guest",
                last_name="User",
                email="guest@example.com",
                password="sample-password",
                confirm_password="different-password",
            )


if __name__ == "__main__":
    unittest.main()
