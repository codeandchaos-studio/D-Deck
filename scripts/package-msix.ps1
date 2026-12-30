param(
    [string]$Version = "",
    [string]$OutputDir = "release/windows",
    [string]$BinaryPath = "src-tauri/target/release/d-deck.exe",
    [switch]$SignDevCert
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

if ([string]::IsNullOrWhiteSpace($Version)) {
    $pkg = Get-Content -Path (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
    $Version = [string]$pkg.version
}

$CleanVersion = ($Version -replace '^v', '').Trim()
if ($CleanVersion -notmatch '^(\d+)\.(\d+)\.(\d+)') {
    throw "Invalid version '$Version'. Expected semver like 3.2.0."
}
$MsixVersion = "$($Matches[1]).$($Matches[2]).$($Matches[3]).0"

function Find-WinSdkTool {
    param([string]$ExeName)

    $candidates = @()

    $kitsRoot = "C:\Program Files (x86)\Windows Kits\10\bin"
    if (Test-Path $kitsRoot) {
        $candidates += Get-ChildItem -Path $kitsRoot -Filter $ExeName -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '\\x64\\' }
    }

    $localTools = Join-Path $env:USERPROFILE ".local\winsdk-buildtools\bin"
    if (Test-Path $localTools) {
        $candidates += Get-ChildItem -Path $localTools -Filter $ExeName -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '\\x64\\' }
    }

    if ($candidates.Count -gt 0) {
        $best = $candidates | Sort-Object FullName -Descending | Select-Object -First 1
        return $best.FullName
    }

    $cmd = Get-Command $ExeName -ErrorAction SilentlyContinue
    if ($cmd) {
        return $cmd.Source
    }

    return $null
}

$MakeAppx = Find-WinSdkTool -ExeName "makeappx.exe"
if (-not $MakeAppx) {
    throw "makeappx.exe (Windows 10/11 SDK x64) not found. Install Windows SDK Build Tools before packaging MSIX."
}

$ResolvedBinary = Resolve-Path $BinaryPath -ErrorAction Stop
$BinaryDir = Split-Path $ResolvedBinary.Path -Parent

$ManifestTemplate = Join-Path $RepoRoot "src-tauri/msix/AppxManifest.xml"
$AssetsSourceDir = Join-Path $RepoRoot "src-tauri/msix/Assets"
if (-not (Test-Path $ManifestTemplate)) {
    throw "Missing manifest template: $ManifestTemplate"
}

$RequiredTiles = @("150x150.png", "44x44.png", "50x50.png", "310x150.png")
foreach ($tile in $RequiredTiles) {
    $tilePath = Join-Path $AssetsSourceDir $tile
    if (-not (Test-Path $tilePath)) {
        throw "Missing required Microsoft Store tile asset: $tilePath"
    }
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$ResolvedOutDir = (Resolve-Path $OutputDir).Path
$OutMsixPath = Join-Path $ResolvedOutDir "D-Deck-Store-$CleanVersion.msix"

$StageDir = Join-Path $env:TEMP ("ddeck-msix-stage-" + [Guid]::NewGuid().ToString("N"))

try {
    New-Item -ItemType Directory -Force -Path $StageDir | Out-Null
    $StageAssets = Join-Path $StageDir "Assets"
    New-Item -ItemType Directory -Force -Path $StageAssets | Out-Null

    # Copy Tauri Win32 binary and any optional side-by-side runtime files
    Copy-Item $ResolvedBinary.Path (Join-Path $StageDir "d-deck.exe") -Force
    $WebViewLoader = Join-Path $BinaryDir "WebView2Loader.dll"
    if (Test-Path $WebViewLoader) {
        Copy-Item $WebViewLoader (Join-Path $StageDir "WebView2Loader.dll") -Force
    }
    $ResourcesDir = Join-Path $BinaryDir "resources"
    if (Test-Path $ResourcesDir) {
        Copy-Item $ResourcesDir (Join-Path $StageDir "resources") -Recurse -Force
    }

    # Copy Microsoft Store tile PNG assets
    foreach ($tile in $RequiredTiles) {
        Copy-Item (Join-Path $AssetsSourceDir $tile) (Join-Path $StageAssets $tile) -Force
    }

    # Prepare & validate AppxManifest.xml
    $manifestRaw = Get-Content -Path $ManifestTemplate -Raw -Encoding UTF8
    $manifestUpdated = [regex]::Replace(
        $manifestRaw,
        '(<Identity\b[^>]*\bVersion=")[^"]+(")',
        ('${1}' + $MsixVersion + '${2}')
    )

    [xml]$xmlCheck = $manifestUpdated
    $idNode = $xmlCheck.Package.Identity
    if ($idNode.Name -ne "CODECHAOS.D-Deck") {
        throw "AppxManifest Identity Name mismatch: $($idNode.Name)"
    }
    if ($idNode.Publisher -ne "CN=1DEED09E-DE2B-4E04-B950-82B3ED197305") {
        throw "AppxManifest Identity Publisher mismatch: $($idNode.Publisher)"
    }
    if ($idNode.Version -ne $MsixVersion) {
        throw "AppxManifest Identity Version mismatch: $($idNode.Version)"
    }
    if ($idNode.ProcessorArchitecture -ne "x64") {
        throw "AppxManifest ProcessorArchitecture mismatch: $($idNode.ProcessorArchitecture)"
    }
    if ($xmlCheck.Package.Properties.PublisherDisplayName -ne "CODE & CHAOS") {
        throw "AppxManifest PublisherDisplayName mismatch: $($xmlCheck.Package.Properties.PublisherDisplayName)"
    }

    $StageManifest = Join-Path $StageDir "AppxManifest.xml"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($StageManifest, $manifestUpdated, $utf8NoBom)

    Write-Host "Packing D-Deck MSIX v$MsixVersion using $MakeAppx..."
    & $MakeAppx pack /o /d $StageDir /p $OutMsixPath
    if ($LASTEXITCODE -ne 0) {
        throw "MakeAppx.exe failed with exit code $LASTEXITCODE"
    }

    if ($SignDevCert) {
        $SignTool = Find-WinSdkTool -ExeName "signtool.exe"
        if (-not $SignTool) {
            throw "signtool.exe not found for -SignDevCert."
        }
        $cert = Get-ChildItem Cert:\CurrentUser\My |
            Where-Object { $_.Subject -eq "CN=1DEED09E-DE2B-4E04-B950-82B3ED197305" } |
            Select-Object -First 1
        if (-not $cert) {
            $cert = New-SelfSignedCertificate -Type Custom -Subject "CN=1DEED09E-DE2B-4E04-B950-82B3ED197305" `
                -KeyUsage DigitalSignature -FriendlyName "D-Deck Local Dev Test" `
                -CertStoreLocation "Cert:\CurrentUser\My" `
                -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
        }
        & $SignTool sign /fd SHA256 /sha1 $cert.Thumbprint $OutMsixPath
        if ($LASTEXITCODE -ne 0) {
            throw "signtool.exe failed with exit code $LASTEXITCODE"
        }
        Write-Host "Signed MSIX with local dev test certificate ($($cert.Thumbprint))."
    } else {
        Write-Host "Created unsigned Store-ready MSIX (Microsoft Store auto-signs on upload)."
    }

    $fileInfo = Get-Item $OutMsixPath
    Write-Host "MSIX output: $($fileInfo.FullName) ($($fileInfo.Length) bytes)"
}
finally {
    if (Test-Path $StageDir) {
        Remove-Item $StageDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
