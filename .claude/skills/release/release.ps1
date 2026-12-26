# Production build, 7-Zip archive and local git tag. Never pushes or deploys.
param([string]$Python = 'venv\Scripts\python.exe')

$ErrorActionPreference = 'Stop'
$root = git -C $PSScriptRoot rev-parse --show-toplevel
Set-Location $root

$date = Get-Date -Format 'yyyy-MM-dd'
$tag = "v$date"
$archive = Join-Path $root "releases/$date.7z"
$sevenZip = "$env:ProgramFiles\7-Zip\7z.exe"

# Check everything before building
$branch = git branch --show-current
if ($branch -ne 'main') { throw "Releases are made from main, but the current branch is '$branch'." }
if (git status --porcelain) { throw 'There are uncommitted or untracked files. Commit them first.' }
if (Test-Path $archive) { throw "$archive already exists." }
if (git tag --list $tag) { throw "Tag $tag already exists." }
if (-not (Test-Path $sevenZip)) { throw "7-Zip not found at $sevenZip." }
if (-not (Test-Path $Python)) { throw "Python not found at $Python." }

$log = & $Python -m pelican content -s publishconf.py 2>&1 | Out-String
Write-Host $log
# Pelican can exit with 0 even when it failed to copy files
if ($LASTEXITCODE -ne 0 -or $log -cmatch '\bERROR\b|Errno') { throw 'The production build failed.' }

# The files go inside a folder named after the date
$stage = Join-Path ([IO.Path]::GetTempPath()) "p5js-release-$([guid]::NewGuid())"
New-Item -ItemType Directory $stage, (Split-Path $archive) -Force | Out-Null
try {
    Copy-Item output (Join-Path $stage $date) -Recurse
    Push-Location $stage
    try { & $sevenZip a $archive $date | Out-Null } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw '7-Zip failed.' }
    & $sevenZip t $archive | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "The archive $archive is damaged." }
}
finally {
    Remove-Item $stage -Recurse -Force
}

git tag $tag
if ($LASTEXITCODE -ne 0) { throw "Could not create tag $tag." }

Write-Host "Created $archive and tag $tag on $(git log -1 --format='%h %s')."
Write-Host "To publish, run yourself: git push origin main $tag"
