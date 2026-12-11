# T146 de 009: envoltorio de PowerShell de evidencia-despliegue.mjs (solo lecturas HTTP públicas; no usa Docker).
# Uso: .\evidencia\scripts\evidencia-despliegue.ps1 [--dominio ayacuchobarber.shop] [--etiqueta publicacion]
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  [Console]::Error.WriteLine('Falta Node 22: evidencia-despliegue lo necesita para las solicitudes y el certificado.')
  exit 1
}
& node "$PSScriptRoot\evidencia-despliegue.mjs" @args
exit $LASTEXITCODE
