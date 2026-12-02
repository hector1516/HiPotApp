# Valida que el tag de release y las tres versiones del proyecto coincidan.
# Uso local:  $env:RELEASE_TAG = 'v1.4.0'; ./scripts/validate-release.ps1
# CI:         build.yml define RELEASE_TAG desde push tag o workflow_dispatch.

$ErrorActionPreference = 'Stop'

$tag = $env:RELEASE_TAG
if ([string]::IsNullOrWhiteSpace($tag)) {
    throw "RELEASE_TAG no está definido."
}
if ($tag -notmatch '^v\d+\.\d+\.\d+$') {
    throw "Tag inválido '$tag'. Use vX.Y.Z (nunca la rama main)."
}

$version = $tag.Substring(1)
$pkg = (Get-Content tauri/package.json -Raw | ConvertFrom-Json).version
$tauri = (Get-Content tauri/src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version
$cargoLine = Select-String -Path tauri/src-tauri/Cargo.toml -Pattern '^version\s*=\s*"([^"]+)"' | Select-Object -First 1
if (-not $cargoLine) { throw "No se encontró version en Cargo.toml" }
$cargo = $cargoLine.Matches[0].Groups[1].Value

$mismatches = @()
if ($pkg -ne $version) { $mismatches += "tauri/package.json=$pkg" }
if ($tauri -ne $version) { $mismatches += "tauri/src-tauri/tauri.conf.json=$tauri" }
if ($cargo -ne $version) { $mismatches += "tauri/src-tauri/Cargo.toml=$cargo" }
if ($mismatches.Count -gt 0) {
    throw "Versión desalineada con el tag $tag ($version): $($mismatches -join ', ')"
}

Write-Host "Tag $tag y versiones OK ($version)"
