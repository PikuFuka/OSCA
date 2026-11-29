# ==============================================================================
# OSCA Single-Window Service Supervisor
# - Opens ONE console window only (no extra minimized CMD windows).
# - Runs MySQL, Laravel API, Queue Worker, and Vite inside a Windows Job Object.
# - Closing this window (X) or pressing Ctrl+C cleanly stops ALL services.
# ==============================================================================

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { $Host.UI.RawUI.WindowTitle = "OSCA Senior Citizen ID System" } catch { }
Clear-Host

# Win32 Job Object + Console Close Handler + C# Process Runner (avoids PS 5.1 runspace thread crashes)
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class OscaJobSupervisor
{
    private const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000;
    private const int JobObjectExtendedLimitInformation = 9;

    [StructLayout(LayoutKind.Sequential)]
    private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
    {
        public long PerProcessUserTimeLimit;
        public long PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize;
        public UIntPtr MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass;
        public uint SchedulingClass;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct IO_COUNTERS
    {
        public ulong ReadOperationCount;
        public ulong WriteOperationCount;
        public ulong OtherOperationCount;
        public ulong ReadTransferCount;
        public ulong WriteTransferCount;
        public ulong OtherTransferCount;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    {
        public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
        public IO_COUNTERS IoInfo;
        public UIntPtr ProcessMemoryLimit;
        public UIntPtr JobMemoryLimit;
        public UIntPtr PeakProcessMemoryUsed;
        public UIntPtr PeakJobMemoryUsed;
    }

    public delegate bool ConsoleCtrlDelegate(uint ctrlType);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(
        IntPtr hJob,
        int infoClass,
        IntPtr lpJobObjectInfo,
        uint cbJobObjectInfoLength
    );

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AssignProcessToJobObject(IntPtr hJob, IntPtr hProcess);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetConsoleCtrlHandler(ConsoleCtrlDelegate handler, bool add);

    private static IntPtr _jobHandle = IntPtr.Zero;
    private static ConsoleCtrlDelegate _ctrlHandler;
    private static string _mysqlAdminPath;
    private static bool _startedMysql;

    public static void Initialize(string mysqlAdminPath)
    {
        _mysqlAdminPath = mysqlAdminPath;
        _jobHandle = CreateJobObject(IntPtr.Zero, null);
        if (_jobHandle != IntPtr.Zero)
        {
            var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;

            int length = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
            IntPtr ptr = Marshal.AllocHGlobal(length);
            try
            {
                Marshal.StructureToPtr(info, ptr, false);
                SetInformationJobObject(_jobHandle, JobObjectExtendedLimitInformation, ptr, (uint)length);
            }
            finally
            {
                Marshal.FreeHGlobal(ptr);
            }
        }

        _ctrlHandler = new ConsoleCtrlDelegate(OnConsoleCtrl);
        SetConsoleCtrlHandler(_ctrlHandler, true);
    }

    public static void MarkMysqlStarted()
    {
        _startedMysql = true;
    }

    public static Process StartManaged(string filePath, string arguments, string workingDirectory)
    {
        var psi = new ProcessStartInfo
        {
            FileName = filePath,
            Arguments = arguments,
            WorkingDirectory = workingDirectory,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };

        var proc = new Process { StartInfo = psi };
        proc.OutputDataReceived += (s, e) => { };
        proc.ErrorDataReceived += (s, e) => { };
        proc.Start();
        proc.BeginOutputReadLine();
        proc.BeginErrorReadLine();

        if (_jobHandle != IntPtr.Zero && !proc.HasExited)
        {
            try { AssignProcessToJobObject(_jobHandle, proc.Handle); } catch { }
        }
        return proc;
    }

    public static void ShutdownAll()
    {
        if (_startedMysql && !string.IsNullOrEmpty(_mysqlAdminPath) && System.IO.File.Exists(_mysqlAdminPath))
        {
            try
            {
                var psi = new ProcessStartInfo(_mysqlAdminPath, "-u root shutdown")
                {
                    CreateNoWindow = true,
                    UseShellExecute = false
                };
                using (var p = Process.Start(psi))
                {
                    if (p != null) p.WaitForExit(2500);
                }
            }
            catch { }
            _startedMysql = false;
        }

        if (_jobHandle != IntPtr.Zero)
        {
            CloseHandle(_jobHandle);
            _jobHandle = IntPtr.Zero;
        }
    }

    private static bool OnConsoleCtrl(uint ctrlType)
    {
        ShutdownAll();
        return false;
    }
}
"@

$rocket = [char]::ConvertFromUtf32(0x1F680)
$gear = [char]0x2699
$check = [char]0x2714
$lightning = [char]0x26A1
$line = [string]([char]0x2500) * 56

function Test-LocalPort {
    param([int]$Port)
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $async = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        $wait = $async.AsyncWaitHandle.WaitOne(400, $false)
        if ($wait -and $client.Connected) {
            $client.EndConnect($async)
            $client.Close()
            return $true
        }
        $client.Close()
    } catch { }
    return $false
}

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path "$ScriptDir\..").Path
$BackendDir = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$IconPath = Join-Path $ScriptDir "osca_logo.ico"
$DesktopPath = [Environment]::GetFolderPath('Desktop')
if (-not $DesktopPath) { $DesktopPath = Join-Path $env:USERPROFILE 'Desktop' }
$ShortcutPath = Join-Path $DesktopPath 'OSCA.lnk'

$PhpExe = if (Test-Path "C:\xampp\php\php.exe") { "C:\xampp\php\php.exe" } else { "php" }
$MysqldExe = "C:\xampp\mysql\bin\mysqld.exe"
$MysqlAdminExe = "C:\xampp\mysql\bin\mysqladmin.exe"
$MyIni = "C:\xampp\mysql\bin\my.ini"
$NpmCmd = (Get-Command npm.cmd -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
if (-not $NpmCmd) { $NpmCmd = "npm.cmd" }

[OscaJobSupervisor]::Initialize($MysqlAdminExe)

Write-Host ""
Write-Host "  ____   ____   ____    _    " -ForegroundColor Blue
Write-Host " / __ \ / ___| / ___|  / \   " -ForegroundColor Blue
Write-Host "| |  | |\___ \| |     / _ \  " -ForegroundColor Blue
Write-Host "| |  | | ___) | |___ / ___ \ " -ForegroundColor Blue
Write-Host " \____/ |____/ \____/_/   \_\ " -ForegroundColor Blue
Write-Host ""
Write-Host "  $line" -ForegroundColor Gray
Write-Host "   $rocket  OSCA Core Application Server (Single Window)" -ForegroundColor Cyan
Write-Host "  $line" -ForegroundColor Gray
Write-Host ""

Set-Location $ProjectRoot

try {
    # 1. Desktop Shortcut Check
    Write-Host -NoNewline "  [$gear] Verifying desktop shortcut .................. " -ForegroundColor Gray
    try {
        $existed = Test-Path $ShortcutPath
        $WshShell = New-Object -ComObject WScript.Shell
        $Shortcut = $WshShell.CreateShortcut($ShortcutPath)
        $Shortcut.TargetPath = Join-Path $ScriptDir 'start.bat'
        $Shortcut.IconLocation = $IconPath
        $Shortcut.WorkingDirectory = $ScriptDir
        $Shortcut.Save()
        if ($existed) { Write-Host "[READY]" -ForegroundColor Green } else { Write-Host "[CREATED]" -ForegroundColor Green }
    } catch {
        Write-Host "[SKIPPED]" -ForegroundColor Yellow
    }

    # 2. Dependencies Check
    Write-Host -NoNewline "  [$gear] Verifying project dependencies .............. " -ForegroundColor Gray
    $RootModules = Join-Path $ProjectRoot "node_modules"
    $FrontendModules = Join-Path $FrontendDir "node_modules"
    $VendorDir = Join-Path $BackendDir "vendor"

    if (-not (Test-Path $RootModules) -or -not (Test-Path $FrontendModules) -or -not (Test-Path $VendorDir)) {
        Write-Host "[INSTALLING]" -ForegroundColor Yellow
        if (-not (Test-Path $RootModules)) { & $NpmCmd install --quiet | Out-Null }
        if (-not (Test-Path $FrontendModules)) { & $NpmCmd install --prefix $FrontendDir --quiet | Out-Null }
        if (-not (Test-Path $VendorDir)) {
            Push-Location $BackendDir
            composer install --no-interaction --quiet | Out-Null
            Pop-Location
        }
        Write-Host "  [$gear] Dependencies installed ...................... [READY]" -ForegroundColor Green
    } else {
        Write-Host "[READY]" -ForegroundColor Green
    }

    # 3. Start MySQL (inside this job object, no new window)
    Write-Host -NoNewline "  [$gear] Starting MySQL database (port 3306) ......... " -ForegroundColor Gray
    $mysqlReady = Test-LocalPort -Port 3306
    if ($mysqlReady) {
        Write-Host "[RUNNING]" -ForegroundColor Green
    } elseif (Test-Path $MysqldExe) {
        $mysqlArgs = if (Test-Path $MyIni) { "--defaults-file=`"$MyIni`" --standalone" } else { "--standalone" }
        [void][OscaJobSupervisor]::StartManaged($MysqldExe, $mysqlArgs, (Split-Path $MysqldExe))
        [OscaJobSupervisor]::MarkMysqlStarted()

        for ($i = 0; $i -lt 20; $i++) {
            Start-Sleep -Seconds 1
            if (Test-LocalPort -Port 3306) { $mysqlReady = $true; break }
        }
        if ($mysqlReady) { Write-Host "[STARTED]" -ForegroundColor Green } else { Write-Host "[TIMEOUT]" -ForegroundColor Red }
    } else {
        Write-Host "[START VIA XAMPP]" -ForegroundColor Yellow
    }

    # 4. Sync migrations & verify storage symlink (repair broken junction if moved)
    if ($mysqlReady) {
        Write-Host -NoNewline "  [$gear] Syncing database & storage link ............. " -ForegroundColor Gray
        Push-Location $BackendDir
        & $PhpExe artisan migrate --force 2>&1 | Out-Null

        $storageLink = Join-Path $BackendDir "public\storage"
        $expectedTarget = (Resolve-Path (Join-Path $BackendDir "storage\app\public")).Path
        $needsLink = $true
        $linkItem = Get-Item -LiteralPath $storageLink -Force -ErrorAction SilentlyContinue
        if ($linkItem) {
            $currentTarget = $linkItem.Target
            if ($currentTarget -and (Test-Path $currentTarget) -and ($currentTarget.TrimEnd('\') -ieq $expectedTarget.TrimEnd('\'))) {
                $needsLink = $false
            } else {
                cmd /c rmdir "`"$storageLink`"" 2>$null | Out-Null
            }
        }
        if ($needsLink) {
            & $PhpExe artisan storage:link --force 2>&1 | Out-Null
        }
        Pop-Location
        Write-Host "[READY]" -ForegroundColor Green
    }

    # 5. Start Laravel API (:8000), Queue Worker, and Vite (:3000) inside this 1 window's Job Object
    Write-Host -NoNewline "  [$gear] Starting Laravel API (port 8000) ............ " -ForegroundColor Gray
    if (Test-LocalPort -Port 8000) {
        Write-Host "[RUNNING]" -ForegroundColor Green
    } else {
        [void][OscaJobSupervisor]::StartManaged($PhpExe, "artisan serve --host=127.0.0.1 --port=8000", $BackendDir)
        Write-Host "[STARTED]" -ForegroundColor Green
    }

    Write-Host -NoNewline "  [$gear] Starting background queue worker ............ " -ForegroundColor Gray
    $queueProc = [OscaJobSupervisor]::StartManaged($PhpExe, "artisan queue:work --sleep=1 --tries=3 --timeout=600", $BackendDir)
    Write-Host "[STARTED]" -ForegroundColor Green

    Write-Host -NoNewline "  [$gear] Starting Vite frontend (port 3000) .......... " -ForegroundColor Gray
    if (Test-LocalPort -Port 3000) {
        Write-Host "[RUNNING]" -ForegroundColor Green
    } else {
        [void][OscaJobSupervisor]::StartManaged($NpmCmd, "run dev --prefix `"$FrontendDir`"", $ProjectRoot)
        Write-Host "[STARTED]" -ForegroundColor Green
    }

    # 6. Wait for both API and Frontend to respond
    Write-Host -NoNewline "  [$gear] Waiting for services to respond " -ForegroundColor Gray
    $apiConnected = $false
    $frontendConnected = $false
    for ($i = 0; $i -lt 35; $i++) {
        if (-not $apiConnected) {
            try {
                $r = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/seniors/next-id" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
                if ($r.StatusCode -eq 200) { $apiConnected = $true }
            } catch { }
        }
        if (-not $frontendConnected) {
            if (Test-LocalPort -Port 3000) { $frontendConnected = $true }
        }
        if ($apiConnected -and $frontendConnected) { break }
        Write-Host -NoNewline "." -ForegroundColor Yellow
        Start-Sleep -Seconds 1
    }

    if ($apiConnected -and $frontendConnected) {
        Write-Host " [READY]" -ForegroundColor Green
    } else {
        Write-Host " [PARTIAL]" -ForegroundColor Yellow
    }

    Write-Host ""
    Write-Host "  $line" -ForegroundColor Gray
    Write-Host "   $check  OSCA is running!" -ForegroundColor Green
    Write-Host "   $lightning  App URL:   http://localhost:3000" -ForegroundColor Cyan
    Write-Host "   $lightning  API URL:   http://127.0.0.1:8000" -ForegroundColor Cyan
    Write-Host "   $lightning  MySQL:     127.0.0.1:3306" -ForegroundColor Cyan
    Write-Host "   $lightning  Queue:     Running (background exports & backups)" -ForegroundColor Cyan
    Write-Host "  $line" -ForegroundColor Gray
    Write-Host ""
    Write-Host "  Keep this window open while using OSCA." -ForegroundColor Yellow
    Write-Host "  Close this window (X) or press Ctrl+C to stop ALL services." -ForegroundColor White
    Write-Host ""

    # Open browser
    Start-Process "http://localhost:3000"

    # Keep this single console alive; auto-restart queue worker if it ever drops
    while ($true) {
        Start-Sleep -Seconds 2
        if ($queueProc -and $queueProc.HasExited) {
            $queueProc = [OscaJobSupervisor]::StartManaged($PhpExe, "artisan queue:work --sleep=1 --tries=3 --timeout=600", $BackendDir)
        }
    }
}
catch {
    Write-Host ""
    Write-Host "  [ERROR] $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "  $($_.ScriptStackTrace)" -ForegroundColor DarkGray
    Write-Host ""
    Read-Host "  Press Enter to close"
    exit 1
}
finally {
    Write-Host ""
    Write-Host "  Stopping all OSCA services..." -ForegroundColor Yellow
    [OscaJobSupervisor]::ShutdownAll()
    Write-Host "  All services stopped." -ForegroundColor Green
}
