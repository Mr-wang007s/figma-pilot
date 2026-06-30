@echo off
setlocal enabledelayedexpansion

REM ============================================
REM   Figma Pilot — Railway Cloud Deployment
REM ============================================
REM
REM Usage:
REM   deploy-railway.cmd              Interactive deploy (attached, streams logs)
REM   deploy-railway.cmd --detach     Deploy in background
REM   deploy-railway.cmd --ci         CI mode (build logs only, then exit)
REM   deploy-railway.cmd --verbose    Debug output
REM
REM CI/CD (non-interactive):
REM   set RAILWAY_TOKEN=<project-token>
REM   deploy-railway.cmd --ci
REM ============================================

set "RAILWAY=node D:\ProgramData\nodejs\node_modules\@railway\cli\bin\railway.js"
set "DEPLOY_FLAGS="
set "CLOUD_URL=https://figma-pilot.up.railway.app"

REM Parse arguments
:parse_args
if "%~1"=="" goto :args_done
if "%~1"=="--detach" set "DEPLOY_FLAGS=!DEPLOY_FLAGS! --detach"
if "%~1"=="-d"       set "DEPLOY_FLAGS=!DEPLOY_FLAGS! --detach"
if "%~1"=="--ci"     set "DEPLOY_FLAGS=!DEPLOY_FLAGS! --ci"
if "%~1"=="-c"       set "DEPLOY_FLAGS=!DEPLOY_FLAGS! --ci"
if "%~1"=="--verbose" set "DEPLOY_FLAGS=!DEPLOY_FLAGS! --verbose"
if "%~1"=="-v"       set "DEPLOY_FLAGS=!DEPLOY_FLAGS! --verbose"
shift
goto :parse_args
:args_done

echo.
echo  ===== Figma Pilot - Railway Deploy =====
echo.

REM ---- Step 1: Authentication ----
if defined RAILWAY_TOKEN (
    echo  [Auth] Using RAILWAY_TOKEN environment variable
    echo.
) else (
    %RAILWAY% whoami >nul 2>&1
    if !ERRORLEVEL! neq 0 (
        echo  [Auth] Not logged in. Starting browserless login...
        echo.
        %RAILWAY% login --browserless
        if !ERRORLEVEL! neq 0 (
            echo.
            echo  [ERROR] Login failed.
            exit /b 1
        )
        echo.
        echo  [Auth] Login successful!
    ) else (
        for /f "tokens=*" %%u in ('%RAILWAY% whoami 2^>nul') do set "USER=%%u"
        echo  [Auth] Logged in as: !USER!
    )
)
echo.

REM ---- Step 2: Project Link ----
if not defined RAILWAY_TOKEN (
    %RAILWAY% status >nul 2>&1
    if !ERRORLEVEL! neq 0 (
        echo  [Link] No project linked. Starting link wizard...
        echo.
        %RAILWAY% link
        if !ERRORLEVEL! neq 0 (
            echo  [ERROR] Link failed.
            exit /b 1
        )
        echo  [Link] Project linked!
    ) else (
        echo  [Link] Project already linked.
    )
    echo.
)

REM ---- Step 3: Deploy ----
echo  [Deploy] Running: railway up %DEPLOY_FLAGS%
echo  [Deploy] Dockerfile: apps/cloud/Dockerfile
echo  [Deploy] Target: %CLOUD_URL%
echo.

%RAILWAY% up %DEPLOY_FLAGS%
if !ERRORLEVEL! neq 0 (
    echo.
    echo  [ERROR] Deployment failed! Use --verbose for details.
    exit /b 1
)

echo.
echo  ===== Deployment Triggered =====
echo.
echo  Service URL:  %CLOUD_URL%
echo  Health Check: %CLOUD_URL%/health
echo  View logs:    railway logs
echo.

endlocal
