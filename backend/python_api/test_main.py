import unittest
from unittest.mock import patch

import mysql.connector
from fastapi import HTTPException

import main


class FakeCursor:
    def __init__(self, rows):
        self.rows = rows
        self.query = None
        self.closed = False

    def execute(self, query):
        self.query = query

    def fetchall(self):
        return self.rows

    def close(self):
        self.closed = True


class FakeConnection:
    def __init__(self, rows):
        self.cursor_instance = FakeCursor(rows)
        self.closed = False

    def cursor(self, dictionary=False):
        if not dictionary:
            raise AssertionError("The accommodations query needs dictionary rows.")
        return self.cursor_instance

    def close(self):
        self.closed = True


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
        self.assertTrue(connection.cursor_instance.closed)
        self.assertTrue(connection.closed)

    def test_database_error_returns_service_unavailable(self):
        with patch.object(
            main,
            "get_database_connection",
            side_effect=mysql.connector.Error("database unavailable"),
        ):
            with self.assertRaises(HTTPException) as raised:
                main.public_accommodations()

        self.assertEqual(raised.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
