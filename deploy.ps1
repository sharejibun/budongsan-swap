$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$siteId = '01c45b59-60a5-470b-afcd-d5722cfc70ea'

Write-Host '1/4. Running unit tests...' -ForegroundColor Cyan
npm.cmd run test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '2/4. Running TypeScript check & Vite build...' -ForegroundColor Cyan
npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '3/4. Checking Netlify CLI session...' -ForegroundColor Cyan
npx.cmd netlify-cli status | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Opening Netlify login...' -ForegroundColor Yellow
  npx.cmd netlify-cli login
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host '4/4. Deploying to Netlify production...' -ForegroundColor Cyan
npx.cmd netlify-cli deploy --prod --site $siteId
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host 'Deploy complete!' -ForegroundColor Green
