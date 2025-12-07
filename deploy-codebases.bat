@echo off
echo ==========================================
echo Multi-Codebase Deployment
echo ==========================================
echo.

cd /d C:\Users\Mezooz\anrtestproject

:: Deploy core
echo [1/4] Deploying CORE codebase...
echo      (health, auth, stripe, polymarket, dashboard)
firebase deploy --only functions:core
if %errorlevel% neq 0 (
    echo      WARNING: Core deployment had errors
) else (
    echo      Core deployed successfully
)
echo.
echo Waiting 90 seconds for quota reset...
timeout /t 90 /nobreak

:: Deploy intel
echo [2/4] Deploying INTEL codebase...
echo      (RSS, telegram, OSINT, intel generation)
firebase deploy --only functions:intel
if %errorlevel% neq 0 (
    echo      WARNING: Intel deployment had errors
) else (
    echo      Intel deployed successfully
)
echo.
echo Waiting 90 seconds for quota reset...
timeout /t 90 /nobreak

:: Deploy analysis
echo [3/4] Deploying ANALYSIS codebase...
echo      (assessments, ensemble, calibration, alerts)
firebase deploy --only functions:analysis
if %errorlevel% neq 0 (
    echo      WARNING: Analysis deployment had errors
) else (
    echo      Analysis deployed successfully
)
echo.
echo Waiting 90 seconds for quota reset...
timeout /t 90 /nobreak

:: Deploy scrapers
echo [4/4] Deploying SCRAPERS codebase...
echo      (daily scrapers, ISW, backfill jobs)
firebase deploy --only functions:scrapers
if %errorlevel% neq 0 (
    echo      WARNING: Scrapers deployment had errors
) else (
    echo      Scrapers deployed successfully
)

echo.
echo ==========================================
echo Deployment Complete!
echo ==========================================
echo.
echo If any codebase failed, redeploy it individually:
echo   firebase deploy --only functions:core
echo   firebase deploy --only functions:intel
echo   firebase deploy --only functions:analysis
echo   firebase deploy --only functions:scrapers
echo.
pause