#requires -Version 5.1
<#
.SYNOPSIS
  Publish the newest PF2e-CM source ZIP next to this script to GitHub main.
.DESCRIPTION
  Clones the repository to a temporary directory, copies module source files
  from the ZIP root (determined by module.json), commits and pushes to main,
  then pushes a version tag to trigger the existing GitHub Actions release.
  The ZIP must contain a source module, not only a Foundry release artifact.
.PARAMETER ZipPath
  ZIP filename or full path. May be omitted only when exactly one ZIP lies
  next to the script; with several ZIPs the script stops instead of guessing.
.PARAMETER NoRelease
  Push main without creating the version tag / GitHub Release.
.PARAMETER PruneMissing
  Also remove tracked files missing from the ZIP inside known module folders.
.PARAMETER Preview
  Display the intended changes without committing or pushing.
#>
[CmdletBinding(SupportsShouldProcess=$true, ConfirmImpact='High')]
param(
    [string]$ZipPath,
    [switch]$NoRelease,
    [switch]$PruneMissing,
    [switch]$Preview
)

$ErrorActionPreference = 'Stop'
$failed = $false
$RepoUrl = 'https://github.com/oth3llo/PF2e-CM.git'
$ModuleId = 'pf2e-mobile-player'
$ReleaseManifest = 'https://github.com/oth3llo/PF2e-CM/releases/latest/download/module.json'
$workspace = Join-Path ([System.IO.Path]::GetTempPath()) ('pf2e-cm-publish-' + [guid]::NewGuid().ToString('N'))
$extractPath = Join-Path $workspace 'extract'
$checkoutPath = Join-Path $workspace 'repo'

function Invoke-Git {
    param([Parameter(Mandatory=$true)][string[]]$GitArgs)
    & git @GitArgs
    if ($LASTEXITCODE -ne 0) {
        throw ('git ' + ($GitArgs -join ' ') + ' failed with exit code ' + $LASTEXITCODE)
    }
}
function Get-GitText {
    param([Parameter(Mandatory=$true)][string[]]$GitArgs)
    $result = & git @GitArgs
    if ($LASTEXITCODE -ne 0) {
        throw ('git ' + ($GitArgs -join ' ') + ' failed with exit code ' + $LASTEXITCODE)
    }
    return ($result -join "`n")
}
function Assert-ArchivePaths {
    param([string]$Archive)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($Archive)
    try {
        foreach ($entry in $zip.Entries) {
            $name = $entry.FullName.Replace('\','/')
            $segments = $name.Split('/')
            if ($name.StartsWith('/') -or $name -match '^[A-Za-z]:' -or
                $segments -contains '..' -or $segments -contains '.git') {
                throw "Unsafe ZIP entry: $name"
            }
        }
    }
    finally { $zip.Dispose() }
}
function Write-Utf8NoBom {
    param([string]$Path, [string]$Value)
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Value, $encoding)
}

try {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw 'Git was not found. Install Git for Windows and rerun.'
    }
    if (-not (Get-Command Expand-Archive -ErrorAction SilentlyContinue)) {
        throw 'Expand-Archive was not found. PowerShell 5.1 or later is required.'
    }

    if ([string]::IsNullOrWhiteSpace($ZipPath)) {
        $zips = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.zip' -File)
        if ($zips.Count -eq 0) { throw 'No ZIP found next to the script.' }
        if ($zips.Count -gt 1) {
            throw ("Several ZIPs found, pass -ZipPath explicitly: " + (($zips | ForEach-Object Name) -join ', '))
        }
        $ZipPath = $zips[0].FullName
    }
    elseif (-not [System.IO.Path]::IsPathRooted($ZipPath)) {
        $ZipPath = Join-Path $PSScriptRoot $ZipPath
    }
    $ZipPath = (Resolve-Path -LiteralPath $ZipPath).ProviderPath
    Write-Host "Source ZIP: $ZipPath" -ForegroundColor Cyan
    Assert-ArchivePaths -Archive $ZipPath

    New-Item -ItemType Directory -Path $extractPath -Force | Out-Null
    Expand-Archive -LiteralPath $ZipPath -DestinationPath $extractPath -Force
    $manifests = @(Get-ChildItem -LiteralPath $extractPath -Recurse -File -Filter 'module.json' |
        Where-Object { $_.FullName -notmatch '[\\/](dist|\.git)[\\/]' })
    if ($manifests.Count -ne 1) {
        throw "Expected exactly one source module.json; found $($manifests.Count). Use a source ZIP."
    }
    $sourceRoot = $manifests[0].Directory.FullName
    $manifest = Get-Content -LiteralPath $manifests[0].FullName -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.id -ne $ModuleId) { throw "Wrong module id '$($manifest.id)'; expected '$ModuleId'." }
    $version = [string]$manifest.version
    if ($version -notmatch '^\d+\.\d+\.\d+$') {
        throw "Version '$version' must be a release number like 0.1.1."
    }
    $tag = 'v' + $version
    $manifest.manifest = $ReleaseManifest
    $manifest.download = "https://github.com/oth3llo/PF2e-CM/releases/download/$tag/module.zip"
    $manifestJson = ConvertTo-Json -InputObject $manifest -Depth 40

    Write-Host "Module: $ModuleId | Version: $version | Tag: $tag" -ForegroundColor Cyan
    $hasMain = Get-GitText -GitArgs @('ls-remote','--heads',$RepoUrl,'main')
    if ($hasMain) {
        Invoke-Git -GitArgs @('clone','--quiet','--branch','main','--single-branch',$RepoUrl,$checkoutPath)
    } else {
        Invoke-Git -GitArgs @('clone','--quiet',$RepoUrl,$checkoutPath)
        Invoke-Git -GitArgs @('-C',$checkoutPath,'checkout','-B','main')
    }
    if (-not (Test-Path -LiteralPath (Join-Path $checkoutPath '.git'))) {
        throw 'Clone did not produce a Git working tree.'
    }

    # When a release tag exists already, do not overwrite an immutable release.
    if (-not $NoRelease) {
        $existingTag = Get-GitText -GitArgs @('ls-remote','--tags','--refs',$RepoUrl,"refs/tags/$tag")
        if ($existingTag) { throw "The tag $tag already exists. Increase version in the ZIP module.json." }
        if (-not (Test-Path -LiteralPath (Join-Path $sourceRoot '.github/workflows/release.yml')) -and
            -not (Test-Path -LiteralPath (Join-Path $checkoutPath '.github/workflows/release.yml'))) {
            throw 'Missing .github/workflows/release.yml. Publish the starter ZIP first.'
        }
        if (-not (Test-Path -LiteralPath (Join-Path $sourceRoot 'tools/build_release.py')) -and
            -not (Test-Path -LiteralPath (Join-Path $checkoutPath 'tools/build_release.py'))) {
            throw 'Missing tools/build_release.py. Publish the starter ZIP first.'
        }
    }

    $copied = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    $files = @(Get-ChildItem -LiteralPath $sourceRoot -File -Recurse | Where-Object {
        $relative = $_.FullName.Substring($sourceRoot.Length).TrimStart('\','/').Replace('\','/')
        ($relative -notmatch '(^|/)(\.git|dist|node_modules)(/|$)') -and ($relative -ne 'module.json')
    })
    foreach ($file in $files) {
        $relative = $file.FullName.Substring($sourceRoot.Length).TrimStart('\','/').Replace('\','/')
        $target = Join-Path $checkoutPath ($relative.Replace('/',[IO.Path]::DirectorySeparatorChar))
        $targetDir = Split-Path -Parent $target
        if (-not (Test-Path -LiteralPath $targetDir)) { New-Item -ItemType Directory -Path $targetDir -Force | Out-Null }
        Copy-Item -LiteralPath $file.FullName -Destination $target -Force
        [void]$copied.Add($relative)
    }
    Write-Utf8NoBom -Path (Join-Path $checkoutPath 'module.json') -Value ($manifestJson + "`n")
    [void]$copied.Add('module.json')

    if ($PruneMissing) {
        # Keep in sync with PACKAGE_DIRS in tools/build_release.py.
        $managedFolders = @('src-v0710','styles-v0710','lang-v0710','assets','packs')
        $tracked = Get-GitText -GitArgs @('-C',$checkoutPath,'ls-files')
        foreach ($relative in ($tracked -split "`n")) {
            $relative = $relative.Trim()
            if (-not $relative) { continue }
            $top = ($relative -split '/')[0]
            if (($managedFolders -contains $top) -and (-not $copied.Contains($relative))) {
                $stalePath = Join-Path $checkoutPath ($relative.Replace('/',[IO.Path]::DirectorySeparatorChar))
                if (Test-Path -LiteralPath $stalePath -PathType Leaf) {
                    Remove-Item -LiteralPath $stalePath -Force
                    Write-Host "Removed obsolete module file: $relative" -ForegroundColor Yellow
                }
            }
        }
    }

    Invoke-Git -GitArgs @('-C',$checkoutPath,'add','-A')
    $status = Get-GitText -GitArgs @('-C',$checkoutPath,'status','--short')
    if (-not $status) {
        Write-Host 'No file changes detected.' -ForegroundColor Yellow
        if ($Preview) { return }
        if ($NoRelease) { return }
        # An unchanged working tree can still be tagged if this version has not yet been released.
    } else {
        Write-Host "Changes:`n$status" -ForegroundColor Cyan
    }

    if ($Preview) {
        Write-Host 'PREVIEW: no commits, pushes or tags were made.' -ForegroundColor Green
        return
    }
    if (-not $PSCmdlet.ShouldProcess("$RepoUrl/main", "Commit, push and $(if ($NoRelease) { 'skip release' } else { "publish $tag" })")) {
        return
    }
    if ($status) {
        Invoke-Git -GitArgs @('-C',$checkoutPath,'commit','-m',"Update PF2e-CM to $version")
        Invoke-Git -GitArgs @('-C',$checkoutPath,'push','origin','main')
        Write-Host 'Pushed changes to main.' -ForegroundColor Green
    }
    if (-not $NoRelease) {
        Invoke-Git -GitArgs @('-C',$checkoutPath,'tag','-a',$tag,'-m',"PF2e-CM $version")
        Invoke-Git -GitArgs @('-C',$checkoutPath,'push','origin',$tag)
        Write-Host "Pushed $tag. GitHub Actions will build the Foundry release." -ForegroundColor Green
        Write-Host "Check: https://github.com/oth3llo/PF2e-CM/actions"
        Write-Host "Manifest (after successful release): $ReleaseManifest"
    }
}
catch {
    # Write-Error would itself throw under ErrorActionPreference Stop.
    [Console]::Error.WriteLine('ERROR: ' + $_.Exception.Message)
    $failed = $true
}
finally {
    if (Test-Path -LiteralPath $workspace) {
        Remove-Item -LiteralPath $workspace -Recurse -Force -ErrorAction SilentlyContinue
    }
}
if ($failed) { exit 1 }
