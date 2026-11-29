@echo off
title OSCA Senior Citizen ID System
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
if errorlevel 1 (
    echo.
    echo OSCA launcher exited with an error. See details above.
    pause
)
