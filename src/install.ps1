# ErgoPets installer (Windows, current user only, no admin rights). Downloads the add-in's
# manifest to %LOCALAPPDATA%\Ergoswift\ErgoPets and tells Excel where it is.
& {
  $ErrorActionPreference = 'Stop'
  if (Get-Process -Name EXCEL -ErrorAction SilentlyContinue) { Write-Host 'Please close Excel, then run this again.' -ForegroundColor Yellow; return }
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}
  $dir = Join-Path $env:LOCALAPPDATA 'Ergoswift\ErgoPets'
  $key = 'HKCU:\Software\Microsoft\Office\16.0\WEF\Developer'
  $id = '3b012583-5c30-4670-9500-312f30e0e593'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $path = Join-Path $dir 'manifest.xml'
  Invoke-WebRequest -UseBasicParsing -Uri 'https://ergopets.app/addin/manifest.xml' -OutFile $path
  [xml]$xml = Get-Content -Raw -Path $path
  if ($xml.OfficeApp.Id -ne $id) { throw "That file isn't the ErgoPets add-in. Nothing was installed." }
  if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
  New-ItemProperty -Path $key -Name $id -Value $path -PropertyType String -Force | Out-Null
  Write-Host 'ErgoPets is installed. Open Excel and choose Pet yard on the Home tab.' -ForegroundColor Green
}
