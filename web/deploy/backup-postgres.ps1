param(
  [string]$ContainerName = "easyfab-postgres",
  [string]$BackupDir = "C:\EasyFAB-Backups"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $BackupDir "easyfab-$stamp.sql"

docker exec $ContainerName pg_dump -U easyfab -d easyfab --clean --if-exists | Out-File -FilePath $outFile -Encoding utf8
Write-Output "Backup guardado en: $outFile"
