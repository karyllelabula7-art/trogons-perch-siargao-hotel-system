[CmdletBinding()]
param(
    [string]$BackupDirectory = 'C:\xampp\backups\trogons-perch',
    [ValidateRange(1, 3650)]
    [int]$RetentionDays = 30,
    [string]$RestoreFile,
    [string]$TargetDatabase
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Get-EnvironmentValue([string]$Name, [string]$DefaultValue = '') {
    $value = [Environment]::GetEnvironmentVariable($Name)
    if ([string]::IsNullOrWhiteSpace($value)) {
        return $DefaultValue
    }
    return $value.Trim()
}

function Add-PrivateAclRule($Acl, [System.Security.Principal.SecurityIdentifier]$Identity) {
    $inheritance = [System.Security.AccessControl.InheritanceFlags]::ContainerInherit `
        -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit
    $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
        $Identity,
        [System.Security.AccessControl.FileSystemRights]::FullControl,
        $inheritance,
        [System.Security.AccessControl.PropagationFlags]::None,
        [System.Security.AccessControl.AccessControlType]::Allow
    )
    $Acl.AddAccessRule($rule)
}

function Set-PrivateDirectoryAcl([string]$Path) {
    $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $systemUser = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-18')
    $acl = Get-Acl -LiteralPath $Path
    $acl.SetAccessRuleProtection($true, $false)
    $acl.SetOwner($currentUser)
    Add-PrivateAclRule $acl $currentUser
    Add-PrivateAclRule $acl $systemUser
    Set-Acl -LiteralPath $Path -AclObject $acl
}

function New-MySqlOptionsFile([string]$Path, [string]$HostName, [string]$Port, [string]$UserName, [string]$Password) {
    $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $systemUser = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-18')
    $file = [System.IO.File]::Open(
        $Path,
        [System.IO.FileMode]::CreateNew,
        [System.IO.FileAccess]::Write,
        [System.IO.FileShare]::None
    )
    $file.Dispose()

    $acl = [System.Security.AccessControl.FileSecurity]::new()
    $acl.SetAccessRuleProtection($true, $false)
    $acl.SetOwner($currentUser)
    $currentUserRule = [System.Security.AccessControl.FileSystemAccessRule]::new(
        $currentUser,
        [System.Security.AccessControl.FileSystemRights]::FullControl,
        [System.Security.AccessControl.AccessControlType]::Allow
    )
    $systemUserRule = [System.Security.AccessControl.FileSystemAccessRule]::new(
        $systemUser,
        [System.Security.AccessControl.FileSystemRights]::FullControl,
        [System.Security.AccessControl.AccessControlType]::Allow
    )
    $acl.AddAccessRule($currentUserRule)
    $acl.AddAccessRule($systemUserRule)
    Set-Acl -LiteralPath $Path -AclObject $acl

    $escape = {
        param([string]$Value)
        '"' + $Value.Replace('\', '\\').Replace('"', '\"').Replace("`r", '\r').Replace("`n", '\n') + '"'
    }
    $escapedHost = & $escape $HostName
    $escapedUser = & $escape $UserName
    $options = @(
        '[client]'
        ('host=' + $escapedHost)
        ('port=' + $Port)
        ('user=' + $escapedUser)
    )
    if ($Password -ne '') {
        $escapedPassword = & $escape $Password
        $options += ('password=' + $escapedPassword)
    }
    [System.IO.File]::WriteAllText(
        $Path,
        ($options -join "`n") + "`n",
        [System.Text.UTF8Encoding]::new($false)
    )
}

function Get-BackupMacKey([string]$Path, [string]$Passphrase) {
    $header = New-Object byte[] 16
    $stream = [System.IO.File]::OpenRead($Path)
    try {
        if ($stream.Read($header, 0, $header.Length) -ne $header.Length) {
            throw 'The encrypted backup header is incomplete.'
        }
    } finally {
        $stream.Dispose()
    }

    if ([System.Text.Encoding]::ASCII.GetString($header, 0, 8) -ne 'Salted__') {
        throw 'The encrypted backup format is invalid.'
    }

    $salt = New-Object byte[] 8
    [System.Buffer]::BlockCopy($header, 8, $salt, 0, $salt.Length)
    $domain = [System.Text.Encoding]::ASCII.GetBytes('TrogonsPerchBackupHMACv1')
    $saltInput = New-Object byte[] ($domain.Length + $salt.Length)
    [System.Buffer]::BlockCopy($domain, 0, $saltInput, 0, $domain.Length)
    [System.Buffer]::BlockCopy($salt, 0, $saltInput, $domain.Length, $salt.Length)

    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $derivedSaltHash = $sha.ComputeHash($saltInput)
    } finally {
        $sha.Dispose()
    }
    $derivedSalt = New-Object byte[] 16
    [System.Buffer]::BlockCopy($derivedSaltHash, 0, $derivedSalt, 0, $derivedSalt.Length)

    $deriver = [System.Security.Cryptography.Rfc2898DeriveBytes]::new(
        $Passphrase,
        $derivedSalt,
        600000,
        [System.Security.Cryptography.HashAlgorithmName]::SHA256
    )
    try {
        return ,$deriver.GetBytes(32)
    } finally {
        $deriver.Dispose()
    }
}

function Get-BackupMac([string]$Path, [byte[]]$MacKey) {
    $stream = [System.IO.File]::OpenRead($Path)
    $hmac = [System.Security.Cryptography.HMACSHA256]::new($MacKey)
    try {
        return [Convert]::ToBase64String($hmac.ComputeHash($stream))
    } finally {
        $stream.Dispose()
        $hmac.Dispose()
    }
}

function Test-BackupMac([string]$Path, [string]$MacPath, [string]$Passphrase) {
    if (!(Test-Path -LiteralPath $MacPath -PathType Leaf)) {
        throw 'The encrypted backup integrity file is missing.'
    }
    $macKey = Get-BackupMacKey $Path $Passphrase
    try {
        $expected = [Convert]::FromBase64String([System.IO.File]::ReadAllText($MacPath).Trim())
        $actual = [Convert]::FromBase64String((Get-BackupMac $Path $macKey))
        if ($expected.Length -ne $actual.Length) {
            return $false
        }
        $difference = 0
        for ($index = 0; $index -lt $expected.Length; $index++) {
            $difference = $difference -bor ($expected[$index] -bxor $actual[$index])
        }
        return $difference -eq 0
    } finally {
        [Array]::Clear($macKey, 0, $macKey.Length)
    }
}

$appEnvironment = Get-EnvironmentValue 'APP_ENV' 'development'
$isLocal = $appEnvironment -in @('development', 'test')
$databaseName = Get-EnvironmentValue 'DB_NAME' $(if ($isLocal) { 'trogons_perch_db' } else { '' })
$databaseHost = Get-EnvironmentValue 'DB_HOST' $(if ($isLocal) { 'localhost' } else { '' })
$databasePort = Get-EnvironmentValue 'DB_PORT' '3306'

if ($databaseName -notmatch '\A[A-Za-z0-9_]+\z') {
    throw 'Set DB_NAME to a valid database name before running a backup.'
}
if ($databaseHost -eq '' -or $databasePort -notmatch '\A[0-9]{1,5}\z' -or
    [int]$databasePort -lt 1 -or [int]$databasePort -gt 65535) {
    throw 'Set DB_HOST and DB_PORT before running a backup.'
}

if ([string]::IsNullOrWhiteSpace($RestoreFile)) {
    $databaseUser = Get-EnvironmentValue 'BACKUP_DB_USER' $(if ($isLocal) {
        Get-EnvironmentValue 'DB_USER' 'root'
    } else {
        ''
    })
    $databasePassword = Get-EnvironmentValue 'BACKUP_DB_PASS' $(if ($isLocal) {
        Get-EnvironmentValue 'DB_PASS'
    } else {
        ''
    })
} else {
    if ([string]::IsNullOrWhiteSpace($TargetDatabase) -or $TargetDatabase -notmatch '\A[A-Za-z0-9_]+\z') {
        throw 'Restore requires a valid -TargetDatabase name.'
    }
    if ($TargetDatabase -eq $databaseName) {
        throw 'Restore target must differ from the configured source database.'
    }
    $databaseUser = Get-EnvironmentValue 'RESTORE_DB_USER' $(if ($isLocal) {
        Get-EnvironmentValue 'DB_USER' 'root'
    } else {
        ''
    })
    $databasePassword = Get-EnvironmentValue 'RESTORE_DB_PASS' $(if ($isLocal) {
        Get-EnvironmentValue 'DB_PASS'
    } else {
        ''
    })
}

if ([string]::IsNullOrWhiteSpace($databaseUser)) {
    throw 'Configure a dedicated database user for this operation.'
}
if (!$isLocal -and $databaseUser -ieq 'root') {
    throw 'Do not use the MySQL root account for backups or restores in staging/production.'
}
if (!$isLocal) {
    $applicationDatabaseUser = Get-EnvironmentValue 'DB_USER'
    if ($applicationDatabaseUser -eq '') {
        throw 'Set DB_USER to the separate application database account.'
    }
    if ($databaseUser -ieq $applicationDatabaseUser) {
        throw 'Use separate database credentials for the application and backup/restore operations.'
    }
}
if (!$isLocal -and [string]::IsNullOrWhiteSpace($databasePassword)) {
    $passwordSetting = if ([string]::IsNullOrWhiteSpace($RestoreFile)) { 'BACKUP_DB_PASS' } else { 'RESTORE_DB_PASS' }
    throw ('Set ' + $passwordSetting + ' for staging/production.')
}

$passphrase = Get-EnvironmentValue 'TP_BACKUP_ENCRYPTION_KEY'
if ([System.Text.Encoding]::UTF8.GetByteCount($passphrase) -lt 32) {
    throw 'Set TP_BACKUP_ENCRYPTION_KEY to a randomly generated secret of at least 32 bytes.'
}

$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..')).TrimEnd('\')
$backupDirectory = [System.IO.Path]::GetFullPath($BackupDirectory).TrimEnd('\')
if ($backupDirectory.Equals($projectRoot, [System.StringComparison]::OrdinalIgnoreCase) -or
    $backupDirectory.StartsWith($projectRoot + '\', [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Backups must be stored outside the project directory.'
}

$mysqlBinDirectory = 'C:\xampp\mysql\bin'
$mysqlDumpPath = Join-Path $mysqlBinDirectory 'mysqldump.exe'
$mysqlPath = Join-Path $mysqlBinDirectory 'mysql.exe'
$openSslPath = 'C:\xampp\apache\bin\openssl.exe'
if (!(Test-Path -LiteralPath $mysqlDumpPath -PathType Leaf) -or
    !(Test-Path -LiteralPath $mysqlPath -PathType Leaf) -or
    !(Test-Path -LiteralPath $openSslPath -PathType Leaf)) {
    throw 'XAMPP mysqldump, mysql, and OpenSSL executables are required.'
}

[System.IO.Directory]::CreateDirectory($backupDirectory) | Out-Null
$privateDirectory = Join-Path $backupDirectory ('.tp-backup-tmp-' + [Guid]::NewGuid().ToString('N'))
[System.IO.Directory]::CreateDirectory($privateDirectory) | Out-Null
Set-PrivateDirectoryAcl $privateDirectory
$optionsFile = Join-Path $privateDirectory 'mysql-client.cnf'
New-MySqlOptionsFile $optionsFile $databaseHost $databasePort $databaseUser $databasePassword
$plainDumpPath = Join-Path $privateDirectory 'database.sql'

try {
    if (![string]::IsNullOrWhiteSpace($RestoreFile)) {
        $encryptedPath = [System.IO.Path]::GetFullPath($RestoreFile)
        $macPath = $encryptedPath + '.mac'
        if (!(Test-Path -LiteralPath $encryptedPath -PathType Leaf) -or
            !(Test-BackupMac $encryptedPath $macPath $passphrase)) {
            throw 'Backup integrity verification failed; restore cancelled.'
        }

        $targetTables = & $mysqlPath "--defaults-extra-file=$optionsFile" `
            "--database=$TargetDatabase" --batch --skip-column-names --execute='SHOW TABLES' 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw 'Could not inspect the restore target. Ensure it exists and the restore account can access it.'
        }
        if (![string]::IsNullOrWhiteSpace(($targetTables | Out-String).Trim())) {
            throw 'Restore target must be an existing empty database; no data was changed.'
        }

        & $openSslPath enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 `
            -in $encryptedPath -out $plainDumpPath -pass 'env:TP_BACKUP_ENCRYPTION_KEY'
        if ($LASTEXITCODE -ne 0) {
            throw 'Could not decrypt the backup. Check the encryption key.'
        }

        $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
        $startInfo.FileName = $mysqlPath
        $startInfo.Arguments = '--defaults-extra-file="' + $optionsFile + '" --database=' + $TargetDatabase
        $startInfo.UseShellExecute = $false
        $startInfo.RedirectStandardInput = $true
        $process = [System.Diagnostics.Process]::new()
        $process.StartInfo = $startInfo
        if (!$process.Start()) {
            throw 'Could not start the MySQL restore process.'
        }
        $dumpStream = [System.IO.File]::OpenRead($plainDumpPath)
        try {
            $dumpStream.CopyTo($process.StandardInput.BaseStream)
            $process.StandardInput.Close()
            $process.WaitForExit()
        } finally {
            $dumpStream.Dispose()
        }
        if ($process.ExitCode -ne 0) {
            throw 'MySQL restore failed. Check the target database and restore-user permissions.'
        }

        Write-Output ('Restore completed to database: ' + $TargetDatabase)
    } else {
        $timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
        $encryptedPath = Join-Path $backupDirectory ('trogons-perch-' + $timestamp + '.sql.enc')
        $macPath = $encryptedPath + '.mac'
        if (Test-Path -LiteralPath $encryptedPath) {
            throw 'A backup with this timestamp already exists.'
        }

        & $mysqlDumpPath "--defaults-extra-file=$optionsFile" `
            --single-transaction --skip-lock-tables --no-tablespaces --hex-blob `
            --default-character-set=utf8mb4 $databaseName "--result-file=$plainDumpPath"
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $plainDumpPath -PathType Leaf)) {
            throw 'MySQL dump failed. Check the backup-user permissions.'
        }
        if ((Get-Item -LiteralPath $plainDumpPath).Length -lt 1) {
            throw 'MySQL produced an empty backup; no encrypted file was saved.'
        }

        try {
            & $openSslPath enc -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -salt `
                -in $plainDumpPath -out $encryptedPath -pass 'env:TP_BACKUP_ENCRYPTION_KEY'
            if ($LASTEXITCODE -ne 0) {
                throw 'Backup encryption failed.'
            }

            $macKey = Get-BackupMacKey $encryptedPath $passphrase
            try {
                $macValue = Get-BackupMac $encryptedPath $macKey
                [System.IO.File]::WriteAllText(
                    $macPath,
                    $macValue + "`n",
                    [System.Text.UTF8Encoding]::new($false)
                )
            } finally {
                [Array]::Clear($macKey, 0, $macKey.Length)
            }
            if (!(Test-BackupMac $encryptedPath $macPath $passphrase)) {
                throw 'Backup integrity verification failed.'
            }
        } catch {
            foreach ($partialFile in @($encryptedPath, $macPath)) {
                if (Test-Path -LiteralPath $partialFile -PathType Leaf) {
                    Remove-Item -LiteralPath $partialFile -Force
                }
            }
            throw
        }

        $cutoff = (Get-Date).ToUniversalTime().AddDays(-$RetentionDays)
        Get-ChildItem -LiteralPath $backupDirectory -File -Filter 'trogons-perch-*.sql.enc' |
            Where-Object {
                $_.Name -match '\Atrogons-perch-[0-9]{8}-[0-9]{6}\.sql\.enc\z' -and
                $_.LastWriteTimeUtc -lt $cutoff
            } |
            ForEach-Object {
                $oldMacPath = $_.FullName + '.mac'
                Remove-Item -LiteralPath $_.FullName -Force
                if (Test-Path -LiteralPath $oldMacPath -PathType Leaf) {
                    Remove-Item -LiteralPath $oldMacPath -Force
                }
            }

        Write-Output ('Encrypted backup created: ' + $encryptedPath)
    }
} finally {
    if (Test-Path -LiteralPath $privateDirectory -PathType Container) {
        Remove-Item -LiteralPath $privateDirectory -Recurse -Force
    }
}
