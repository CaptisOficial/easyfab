<#
.SYNOPSIS
    Mecanismo autónomo de auto-actualización y reinicio para EasyFAB Web desde Git.

.DESCRIPTION
    Consulta el remoto Git configurado; si existen commits nuevos que afecten a `web/`,
    descarga los cambios (--ff-only), aplica migraciones Prisma, reconstruye y reinicia
    el servidor en modo `docker` (Docker Compose) o `standalone` (Windows Service / IIS).
    Con `-InstallTask` registra una Tarea Programada de Windows para ejecutarse de forma
    autónoma cada N minutos y al iniciar el equipo.
#>
[CmdletBinding()]
param(
    [ValidateSet("docker", "standalone")]
    [string]$Mode = "docker",
    [string]$Remote = "origin",
    [string]$Branch = "master",
    [string]$ServiceName = "EasyFABWeb",
    [int]$IntervalMinutes = 5,
    [string]$TaskName = "EasyFAB-Web-AutoUpdate",
    [switch]$InstallTask,
    [switch]$UninstallTask,
    [switch]$ForceRebuild
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$WebDir = Join-Path $RepoRoot "web"
$LogsDir = Join-Path $WebDir "storage\logs"
$LogFile = Join-Path $LogsDir "auto-update.log"
$LockFile = Join-Path $WebDir "storage\auto-update.lock"

if (-not (Test-Path $LogsDir)) {
    New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null
}

function Write-Log {
    param([string]$Message)
    $ts = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    $line = "[$ts] $Message"
    Write-Output $line
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

# Rotación simple si el log supera 5 MB
if ((Test-Path $LogFile) -and ((Get-Item $LogFile).Length -gt 5MB)) {
    $backupLog = Join-Path $LogsDir "auto-update.prev.log"
    Move-Item -Path $LogFile -Destination $backupLog -Force
}

if ($UninstallTask) {
    if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        Write-Log "Tarea programada '$TaskName' eliminada."
    } else {
        Write-Log "La tarea programada '$TaskName' no existe."
    }
    exit 0
}

if ($InstallTask) {
    $scriptPath = (Resolve-Path $PSCommandPath).Path
    $argList = "-NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`" -Mode $Mode -Remote $Remote -Branch $Branch -ServiceName `"$ServiceName`""
    $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $argList -WorkingDirectory $RepoRoot
    $triggerBoot = New-ScheduledTaskTrigger -AtStartup
    $triggerRepeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
        -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes) `
        -RepetitionDuration (New-TimeSpan -Days 3650)
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 20)
    $principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest

    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($triggerBoot, $triggerRepeat) -Settings $settings -Principal $principal -Force | Out-Null
    Write-Log "Tarea programada '$TaskName' instalada (modo=$Mode, cada $IntervalMinutes min, remoto=$Remote/$Branch)."
    exit 0
}

# Candado anti-solapamiento
if (Test-Path $LockFile) {
    $lockPid = Get-Content $LockFile -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($lockPid -and (Get-Process -Id $lockPid -ErrorAction SilentlyContinue)) {
        Write-Log "Ejecución omitida: proceso PID $lockPid aún en curso."
        exit 0
    }
    Remove-Item $LockFile -Force -ErrorAction SilentlyContinue
}

Set-Content -Path $LockFile -Value $PID -Encoding ASCII

try {
    Write-Log "Verificando cambios en $Remote/$Branch (modo=$Mode)..."
    git -C $RepoRoot fetch $Remote $Branch --prune
    if ($LASTEXITCODE -ne 0) {
        throw "Error al ejecutar git fetch $Remote $Branch."
    }

    $localSha = (git -C $RepoRoot rev-parse HEAD).Trim()
    $remoteSha = (git -C $RepoRoot rev-parse "$Remote/$Branch").Trim()

    if (($localSha -eq $remoteSha) -and (-not $ForceRebuild)) {
        Write-Log "Sin cambios ($($localSha.Substring(0, 7)))."
        exit 0
    }

    if ($localSha -ne $remoteSha) {
        $dirty = git -C $RepoRoot status --porcelain --untracked-files=no
        if ($dirty) {
            throw "Árbol de trabajo con cambios locales sin confirmar; actualización abortada para evitar conflictos."
        }

        Write-Log "Actualizando de $($localSha.Substring(0, 7)) a $($remoteSha.Substring(0, 7))..."
        git -C $RepoRoot pull --ff-only $Remote $Branch
        if ($LASTEXITCODE -ne 0) {
            throw "git pull --ff-only falló; revise divergencia de historial."
        }

        $changedFiles = git -C $RepoRoot diff --name-only $localSha $remoteSha
        $webChanged = $changedFiles | Where-Object { $_ -like "web/*" }
        if ((-not $webChanged) -and (-not $ForceRebuild)) {
            Write-Log "Commits descargados no afectan web/; el servidor continúa activo sin reinicio."
            exit 0
        }
    } else {
        Write-Log "Reconstrucción forzada solicitada (-ForceRebuild)."
    }

    if ($Mode -eq "docker") {
        $composeFile = Join-Path $WebDir "deploy\docker-compose.yml"
        Write-Log "Reconstruyendo y reiniciando contenedores con Docker Compose..."
        docker compose -f $composeFile up -d --build
        if ($LASTEXITCODE -ne 0) {
            throw "docker compose up -d --build falló."
        }
        Write-Log "Aplicando migraciones Prisma en contenedor web..."
        docker compose -f $composeFile exec -T web npx prisma migrate deploy
        if ($LASTEXITCODE -ne 0) {
            throw "npx prisma migrate deploy en contenedor web falló."
        }
        Write-Log "Actualización Docker completada."
    }
    else {
        Push-Location $WebDir
        try {
            $pkgChanged = if ($localSha -ne $remoteSha) {
                (git -C $RepoRoot diff --name-only $localSha $remoteSha) | Where-Object { $_ -in @("web/package.json", "web/package-lock.json") }
            } else { $true }

            if ($pkgChanged) {
                Write-Log "Instalando dependencias (npm ci)..."
                npm.cmd ci
                if ($LASTEXITCODE -ne 0) { throw "npm ci falló." }
            }

            Write-Log "Generando cliente y aplicando migraciones Prisma..."
            npx.cmd prisma generate
            if ($LASTEXITCODE -ne 0) { throw "prisma generate falló." }
            npx.cmd prisma migrate deploy
            if ($LASTEXITCODE -ne 0) { throw "prisma migrate deploy falló." }

            Write-Log "Compilando Next.js (standalone)..."
            npm.cmd run build
            if ($LASTEXITCODE -ne 0) { throw "npm run build falló." }

            $standaloneDir = Join-Path $WebDir ".next\standalone\web"
            if (-not (Test-Path $standaloneDir)) {
                $standaloneDir = Join-Path $WebDir ".next\standalone"
            }
            $staticSrc = Join-Path $WebDir ".next\static"
            $staticDst = Join-Path $standaloneDir ".next\static"
            if (Test-Path $staticSrc) {
                New-Item -ItemType Directory -Path (Split-Path $staticDst -Parent) -Force | Out-Null
                Copy-Item -Path $staticSrc -Destination $staticDst -Recurse -Force
            }
            $publicSrc = Join-Path $WebDir "public"
            if (Test-Path $publicSrc) {
                Copy-Item -Path $publicSrc -Destination (Join-Path $standaloneDir "public") -Recurse -Force
            }

            $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
            if ($svc) {
                Write-Log "Reiniciando servicio Windows '$ServiceName'..."
                Restart-Service -Name $ServiceName -Force
                Write-Log "Servicio '$ServiceName' reiniciado."
            } else {
                Write-Log "Build completado. Servicio '$ServiceName' no encontrado; reinicie el proceso Node manualmente o registre el servicio."
            }
        }
        finally {
            Pop-Location
        }
    }
}
catch {
    Write-Log "ERROR: $($_.Exception.Message)"
    exit 1
}
finally {
    Remove-Item $LockFile -Force -ErrorAction SilentlyContinue
}
