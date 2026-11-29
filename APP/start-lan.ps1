param(
    [string]$XamppPath = "C:\xampp",
    [int]$Port = 8000
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Clear-Host

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path "$ScriptDir\..").Path
$BackendDir = Join-Path $ProjectRoot "backend"
$SpaIndex = Join-Path $BackendDir "public\app\index.html"
$ApacheSetupScript = Join-Path $ProjectRoot "scripts\apache-setup.ps1"
$HttpdExe = Join-Path $XamppPath "apache\bin\httpd.exe"
$PhpExe = if (Test-Path (Join-Path $XamppPath "php\php.exe")) { Join-Path $XamppPath "php\php.exe" } else { "php" }

function Test-PortOpen {
    param([int]$CheckPort)
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $async = $client.BeginConnect("127.0.0.1", $CheckPort, $null, $null)
        $wait = $async.AsyncWaitHandle.WaitOne(500, $false)
        if ($wait -and $client.Connected) {
            $client.EndConnect($async)
            $client.Close()
            return $true
        }
        $client.Close()
    } catch { }
    return $false
}

$line = [string]([char]0x2500) * 58
Write-Host ""
Write-Host "  $line" -ForegroundColor Gray
Write-Host "   OSCA Office LAN Launcher (XAMPP Apache + Queue Worker)" -ForegroundColor Cyan
Write-Host "  $line" -ForegroundColor Gray
Write-Host ""

Set-Location $ProjectRoot

# 1. Ensure production frontend bundle exists (backend/public/app is git-ignored)
Write-Host -NoNewline "  [*] Checking compiled frontend bundle .............. " -ForegroundColor Gray
if (-not (Test-Path $SpaIndex)) {
    Write-Host "[BUILDING]" -ForegroundColor Yellow
    npm run build:frontend
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  [!] Frontend build failed. Fix the errors above and retry." -ForegroundColor Red
        Read-Host "Press Enter to exit"
        exit 1
    }
    Write-Host "  [*] Frontend build ................................. [READY]" -ForegroundColor Green
} else {
    Write-Host "[READY]" -ForegroundColor Green
}

# 2. Configure XAMPP Apache vhost for backend/public on port $Port
Write-Host -NoNewline "  [*] Configuring XAMPP Apache virtual host .......... " -ForegroundColor Gray
try {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $ApacheSetupScript -XamppPath $XamppPath -Port $Port | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "apache-setup exited with $LASTEXITCODE" }
    Write-Host "[READY]" -ForegroundColor Green
} catch {
    Write-Host "[FAILED]" -ForegroundColor Red
    Write-Host "      $_" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

# 3. Ensure MySQL is running on port 3306
Write-Host -NoNewline "  [*] Starting MySQL database (port 3306) ............ " -ForegroundColor Gray
$mysqlRunning = Test-PortOpen -CheckPort 3306
if ($mysqlRunning) {
    Write-Host "[RUNNING]" -ForegroundColor Green
} else {
    $MysqldExe = Join-Path $XamppPath "mysql\bin\mysqld.exe"
    if (Test-Path $MysqldExe) {
        $MyIni = Join-Path $XamppPath "mysql\bin\my.ini"
        $mysqlArgs = if (Test-Path $MyIni) { "--defaults-file=`"$MyIni`" --standalone" } else { "--standalone" }
        Start-Process -FilePath $MysqldExe -ArgumentList $mysqlArgs -WindowStyle Minimized
        for ($i = 0; $i -lt 20; $i++) {
            Start-Sleep -Seconds 1
            if (Test-PortOpen -CheckPort 3306) { $mysqlRunning = $true; break }
        }
        if ($mysqlRunning) { Write-Host "[STARTED]" -ForegroundColor Green }
        else { Write-Host "[TIMEOUT]" -ForegroundColor Yellow }
    } else {
        Write-Host "[START VIA XAMPP]" -ForegroundColor Yellow
    }
}

# 3b. Auto-apply pending database migrations and ensure storage symlink
if ($mysqlRunning) {
    Write-Host -NoNewline "  [*] Syncing database schema & storage .............. " -ForegroundColor Gray
    try {
        Push-Location $BackendDir
        & $PhpExe artisan migrate --force 2>&1 | Out-Null
        if (-not (Test-Path (Join-Path $BackendDir "public\storage"))) {
            & $PhpExe artisan storage:link 2>&1 | Out-Null
        }
        Pop-Location
        Write-Host "[READY]" -ForegroundColor Green
    } catch {
        Pop-Location -ErrorAction SilentlyContinue
        Write-Host "[WARN]" -ForegroundColor Yellow
    }
}

# 4. Ensure XAMPP Apache is running on port $Port
Write-Host -NoNewline "  [*] Starting multi-threaded Apache (port $Port) .... " -ForegroundColor Gray
if (Test-PortOpen -CheckPort $Port) {
    Write-Host "[RUNNING]" -ForegroundColor Green
} elseif (Test-Path $HttpdExe) {
    Start-Process -FilePath $HttpdExe -WorkingDirectory (Join-Path $XamppPath "apache") -WindowStyle Minimized
    $apacheReady = $false
    for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Seconds 1
        if (Test-PortOpen -CheckPort $Port) { $apacheReady = $true; break }
    }
    if ($apacheReady) { Write-Host "[STARTED]" -ForegroundColor Green }
    else { Write-Host "[CHECK XAMPP]" -ForegroundColor Yellow }
} else {
    Write-Host "[NOT FOUND]" -ForegroundColor Red
}

# 5. Ensure Laravel Queue Worker is running for non-blocking exports & backups
Write-Host -NoNewline "  [*] Starting background queue worker ............... " -ForegroundColor Gray
$existingWorker = Get-CimInstance Win32_Process -Filter "Name='php.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match 'artisan\s+queue:work' }

if ($existingWorker) {
    Write-Host "[RUNNING]" -ForegroundColor Green
} else {
    Start-Process -FilePath $PhpExe `
        -ArgumentList "artisan queue:work --sleep=1 --tries=3 --timeout=600" `
        -WorkingDirectory $BackendDir `
        -WindowStyle Minimized
    Write-Host "[STARTED]" -ForegroundColor Green
}

# 6. Detect LAN IPv4 addresses for office PCs
$lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
        $_.IPAddress -notlike '127.*' -and
        $_.IPAddress -notlike '169.254.*' -and
        $_.InterfaceAlias -notmatch 'vEthernet|Loopback|WSL|VirtualBox|VMware'
    } |
    Select-Object -ExpandProperty IPAddress -Unique

Write-Host ""
Write-Host "  $line" -ForegroundColor Gray
Write-Host "   OSCA Office LAN Server is Ready!" -ForegroundColor Green
Write-Host "   This PC:     http://localhost:$Port/app" -ForegroundColor Cyan
if ($lanIps) {
    foreach ($ip in $lanIps) {
        Write-Host "   Office LAN:  http://${ip}:$Port/app" -ForegroundColor Cyan
    }
}
Write-Host "  $line" -ForegroundColor Gray
Write-Host ""

Start-Process "http://localhost:$Port/app"
Start-Sleep -Seconds 2
