# Database backup and restore

`backup_database.ps1` creates an AES-256 encrypted MySQL dump in
`C:\xampp\backups\trogons-perch` by default. It keeps matching backups for 30
days and writes a separate HMAC-SHA256 integrity file (`.mac`). Temporary SQL
and MySQL credentials are stored in a restricted temporary folder and removed
when the script exits.

## Configure

Provide the database connection settings (`APP_ENV`, `DB_HOST`, `DB_PORT`, and
`DB_NAME`) through the machine's protected environment/secret configuration.
For staging and production, also configure a dedicated read-only backup account
as `BACKUP_DB_USER` and `BACKUP_DB_PASS`. See
[`create_app_db_users.sql.example`](./create_app_db_users.sql.example) for the
least-privilege app and backup grants. Run schema migrations separately with a
database administrator account; the application account does not get DDL
permissions.

Set `TP_BACKUP_ENCRYPTION_KEY` to a randomly generated secret with at least 32
UTF-8 bytes. Keep it in a secret manager, separate from the backup files. The
secret is required for both backup and restore; it is not generated or saved by
the script. Do not put the key in source control or beside the backups.

## Create a backup

Run from the project directory using the approved PowerShell execution policy:

```powershell
.\backend\scripts\backup_database.ps1
```

Optional settings:

```powershell
.\backend\scripts\backup_database.ps1 -BackupDirectory 'D:\protected-backups\trogons-perch' -RetentionDays 60
```

Schedule the script under a dedicated Windows account with access to the
database, backup directory, and protected environment secrets. Store a second
copy of both the `.sql.enc` and `.sql.enc.mac` files in protected off-machine
storage.

## Test a restore

Create a separate, empty database first, configure `RESTORE_DB_USER` and
`RESTORE_DB_PASS` with access to it, then run:

```powershell
.\backend\scripts\backup_database.ps1 -RestoreFile 'C:\xampp\backups\trogons-perch\trogons-perch-YYYYMMDD-HHMMSS.sql.enc' -TargetDatabase 'trogons_perch_restore'
```

The optional restore account in the SQL template is restricted to the dedicated
restore schema; adjust the grant if you choose a different target or later add
database objects that require additional restore privileges. The script verifies
the integrity file before decrypting and refuses to restore over a non-empty
database. Test restores regularly. This script backs up MySQL only; uploaded
profile images and other files require a separate backup plan.
