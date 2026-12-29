# Trogon's Perch Siargao Hotel System

A web-based booking system for Trogon's Perch Siargao. Guests can browse rooms, check availability, and book stays. It also supports guest accounts, menu orders, and inquiries. Admins can manage reservations, rooms, rates, orders, and content. The existing application uses HTML, CSS, JavaScript, PHP, and MySQL; a Dockerized FastAPI service now provides the public accommodations endpoint.

## Run the FastAPI service locally

Keep XAMPP's MySQL service running and create a dedicated local MySQL account with read-only access to the three tables used by this endpoint. In phpMyAdmin's SQL tab, replace the password with a strong local-development password and run:

```sql
CREATE USER 'trogons_api'@'%' IDENTIFIED BY 'replace_with_a_long_random_password';
GRANT SELECT ON trogons_perch_db.accommodation_types TO 'trogons_api'@'%';
GRANT SELECT ON trogons_perch_db.accommodation_units TO 'trogons_api'@'%';
GRANT SELECT ON trogons_perch_db.nightly_rates TO 'trogons_api'@'%';
```

This account is for local Docker development only. Do not use the MySQL root account or commit its password.

From the project root in PowerShell, create a private environment file and edit `DB_PASSWORD` to match the password above:

```powershell
Copy-Item .env.example .env
notepad .env
docker compose up --build
```

The root `.env` file is ignored by Git. Once the container starts, check `http://localhost:8000/health/db` and open the interactive API documentation at `http://localhost:8000/docs`. The customer rooms page uses the FastAPI accommodations endpoint when served locally from `localhost` or `127.0.0.1`; the existing PHP endpoint remains in place for other hosts. Customer favorites and all other existing features continue to use their current PHP APIs.

Stop the service with `Ctrl+C`, or run `docker compose down` from the project root.
