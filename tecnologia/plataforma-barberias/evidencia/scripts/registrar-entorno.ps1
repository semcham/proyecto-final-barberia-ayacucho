# T031 de 009: envoltorio de PowerShell de registrar-entorno.mjs. El guardián va primero (código 6 sin hacer nada).
# Uso: .\evidencia\scripts\registrar-entorno.ps1 --carpeta evidencia/carga/<fecha>-<escenario> --herramienta k6 ...
& "$PSScriptRoot\..\..\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  [Console]::Error.WriteLine('Falta Node 22: registrar-entorno necesita leer docker info y docker compose exec desde el equipo.')
  exit 1
}
& node "$PSScriptRoot\registrar-entorno.mjs" @args
exit $LASTEXITCODE
