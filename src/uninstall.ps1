# Removes ErgoPets for the current Windows user, however it was installed.
& {
  if (Get-Process -Name EXCEL -ErrorAction SilentlyContinue) { Write-Host 'Please close Excel, then run this again.' -ForegroundColor Yellow; return }
  Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Office\16.0\WEF\Developer' -Name '3b012583-5c30-4670-9500-312f30e0e593' -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ErgoPets' -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA 'Ergoswift\ErgoPets') -ErrorAction SilentlyContinue
  Write-Host 'ErgoPets is removed.'
}
