# Setup 1x: siapkan profil browser khusus + buka dengan CDP. Aman dijalankan ulang.
# Pakai: powershell -ExecutionPolicy Bypass -File setup_browser.ps1 [-Port 9223]
param([int]$Port = 9223)

$root = Join-Path $env:USERPROFILE ".job-apply"
$profileDir = Join-Path $root "browser-profile"
New-Item -ItemType Directory -Force $profileDir, (Join-Path $root "batches") | Out-Null

# Sudah jalan? selesai.
try { Invoke-RestMethod "http://127.0.0.1:$Port/json/version" -TimeoutSec 2 | Out-Null; Write-Output "OK: browser sudah aktif di port $Port"; exit 0 } catch {}

$candidates = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$exe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) { Write-Error "Edge/Chrome tidak ditemukan. Install salah satu dulu."; exit 1 }

# Jendela sengaja tampil di setup awal supaya user bisa login sendiri.
Start-Process $exe -ArgumentList @("--remote-debugging-port=$Port", "--user-data-dir=`"$profileDir`"", "--no-first-run", "--no-default-browser-check", "https://id.jobstreet.com")
Start-Sleep 4
try { Invoke-RestMethod "http://127.0.0.1:$Port/json/version" -TimeoutSec 5 | Out-Null; Write-Output "OK: browser aktif di port $Port, profil: $profileDir" }
catch { Write-Error "CDP tidak merespons di port $Port. Tutup semua jendela browser lalu ulangi."; exit 1 }
