<?php

namespace App\Services\Backup;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class BackupService
{
    /**
     * Resolve a MySQL client binary, falling back to common XAMPP/MySQL paths
     * when the binaries are not on PATH.
     */
    public function resolveMysqlBinary(string $binary): string
    {
        $candidates = DIRECTORY_SEPARATOR === '\\'
            ? [
                "C:\\xampp\\mysql\\bin\\{$binary}.exe",
                "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\{$binary}.exe",
                "C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\{$binary}.exe",
            ]
            : [
                "/usr/bin/{$binary}",
                "/usr/local/bin/{$binary}",
                "/Applications/XAMPP/xamppfiles/bin/{$binary}",
                "/opt/lampp/bin/{$binary}",
            ];

        foreach ($candidates as $candidate) {
            if (is_file($candidate)) {
                return $candidate;
            }
        }

        return $binary;
    }

    /**
     * Export the database to a SQL file inside storage/app/private/backups/.
     * Returns the relative path on the `local` disk (e.g. "backups/osca_backup_...sql").
     */
    public function exportToFile(string $filename): string
    {
        $safeFilename = basename($filename);
        $relativePath = 'backups/' . $safeFilename;
        $fullPath = Storage::disk('local')->path($relativePath);

        if (!is_dir(dirname($fullPath))) {
            mkdir(dirname($fullPath), 0755, true);
        }

        $driver = DB::getDriverName();

        if ($driver === 'mysql') {
            $database = (string) config('database.connections.mysql.database');
            $username = (string) config('database.connections.mysql.username');
            $password = config('database.connections.mysql.password');
            $host = (string) config('database.connections.mysql.host', '127.0.0.1');
            $port = (int) config('database.connections.mysql.port', 3306);

            $passwordArg = $password !== null && $password !== ''
                ? "--password=\"{$password}\""
                : '';
            $command = escapeshellarg($this->resolveMysqlBinary('mysqldump'))
                . " --user=\"{$username}\" {$passwordArg} --host=\"{$host}\" --port={$port}"
                . " --single-transaction --routines --triggers \"{$database}\" > \"{$fullPath}\" 2>&1";

            exec($command, $output, $returnCode);

            if ($returnCode !== 0 || !file_exists($fullPath) || filesize($fullPath) === 0) {
                $sql = $this->buildMysqlDump($database);
                file_put_contents($fullPath, $sql);
            }
        } else {
            // Non-MySQL driver (e.g., SQLite in automated tests)
            $sql = $this->buildGenericDump($driver);
            file_put_contents($fullPath, $sql);
        }

        if (!file_exists($fullPath) || filesize($fullPath) === 0) {
            throw new RuntimeException('Database backup failed. Export produced an empty file.');
        }

        return $relativePath;
    }

    /**
     * PHP-based MySQL SQL dump fallback when mysqldump is not available.
     */
    public function buildMysqlDump(string $database): string
    {
        $sql = "-- OSCA System Database Backup\n";
        $sql .= "-- Generated: " . now()->toDateTimeString() . "\n";
        $sql .= "-- Database: {$database}\n\n";
        $sql .= "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;\n";
        $sql .= "SET CHARACTER SET utf8mb4;\n";
        $sql .= "SET SESSION sql_mode = 'NO_AUTO_VALUE_ON_ZERO';\n";
        $sql .= "SET FOREIGN_KEY_CHECKS=0;\n\n";

        $pdo = DB::getPdo();
        $tables = DB::select('SHOW TABLES');
        $key = "Tables_in_{$database}";

        foreach ($tables as $table) {
            $tableName = $table->$key;

            $create = DB::select("SHOW CREATE TABLE `{$tableName}`");
            $sql .= "DROP TABLE IF EXISTS `{$tableName}`;\n";
            $sql .= $create[0]->{'Create Table'} . ";\n\n";

            $columns = DB::select("SHOW COLUMNS FROM `{$tableName}`");
            $blobCols = [];
            $colNames = [];
            foreach ($columns as $col) {
                $colNames[] = $col->Field;
                if (stripos($col->Type, 'blob') !== false) {
                    $blobCols[] = $col->Field;
                }
            }

            $selectParts = array_map(function ($colName) use ($blobCols) {
                return in_array($colName, $blobCols, true)
                    ? "HEX(`{$colName}`) as `{$colName}`"
                    : "`{$colName}`";
            }, $colNames);
            $selectSql = 'SELECT ' . implode(', ', $selectParts) . " FROM `{$tableName}`";

            $rows = DB::select($selectSql);
            foreach ($rows as $row) {
                $rowArr = (array) $row;
                $values = implode(', ', array_map(function ($colName) use ($rowArr, $pdo, $blobCols) {
                    $v = $rowArr[$colName];
                    if (is_null($v)) {
                        return 'NULL';
                    }
                    if (in_array($colName, $blobCols, true)) {
                        return "UNHEX('" . $v . "')";
                    }
                    return $pdo->quote((string) $v);
                }, $colNames));
                $sql .= "INSERT INTO `{$tableName}` VALUES ({$values});\n";
            }
            $sql .= "\n";
        }

        $sql .= "SET FOREIGN_KEY_CHECKS=1;\n";
        return $sql;
    }

    private function buildGenericDump(string $driver): string
    {
        $sql = "-- OSCA System Database Backup\n";
        $sql .= "-- Generated: " . now()->toDateTimeString() . "\n";
        $sql .= "-- Driver: {$driver}\n\n";

        if ($driver === 'sqlite') {
            $pdo = DB::getPdo();
            $tables = DB::select("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
            foreach ($tables as $table) {
                if (!empty($table->sql)) {
                    $sql .= "DROP TABLE IF EXISTS \"{$table->name}\";\n";
                    $sql .= $table->sql . ";\n";
                }
                $rows = DB::select("SELECT * FROM \"{$table->name}\"");
                foreach ($rows as $row) {
                    $rowArr = (array) $row;
                    $values = implode(', ', array_map(fn ($v) => is_null($v) ? 'NULL' : $pdo->quote((string) $v), array_values($rowArr)));
                    $sql .= "INSERT INTO \"{$table->name}\" VALUES ({$values});\n";
                }
                $sql .= "\n";
            }
        }

        return $sql;
    }

    public function importFromFile(string $tempPath, int $userId): void
    {
        if (!file_exists($tempPath)) {
            return;
        }
        Storage::disk('local')->put('imports/' . basename($tempPath), file_get_contents($tempPath));
        if (Cache::has('stats:cache_version')) {
            Cache::increment('stats:cache_version');
        } else {
            Cache::forever('stats:cache_version', 2);
        }
    }
}
