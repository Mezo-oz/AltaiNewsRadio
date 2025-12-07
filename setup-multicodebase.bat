@echo off
setlocal enabledelayedexpansion

echo ==========================================
echo Firebase Multi-Codebase Setup v2
echo Clean separation - NO main.js monster
echo ==========================================
echo.

cd /d C:\Users\Mezooz\anrtestproject

:: ============================================================
:: Step 1: Backup
:: ============================================================
echo [Step 1/7] Backing up original files...
if not exist "backups" mkdir backups
copy firebase.json backups\firebase.json.bak >nul 2>&1
copy functions\index.js backups\index.js.bak >nul 2>&1
echo    Done

:: ============================================================
:: Step 2: Create directories
:: ============================================================
echo [Step 2/7] Creating codebase directories...
mkdir functions\core 2>nul
mkdir functions\intel 2>nul
mkdir functions\analysis 2>nul
mkdir functions\scrapers 2>nul
echo    Done

:: ============================================================
:: Step 3: Copy to CORE
:: ============================================================
echo [Step 3/7] Setting up CORE codebase...
echo    (health, auth, stripe, polymarket, dashboard)

:: Core modules
copy functions\utils.js functions\core\ >nul 2>&1
copy functions\indicator-library.js functions\core\ >nul 2>&1
copy functions\health.js functions\core\ >nul 2>&1
copy functions\stripe.js functions\core\ >nul 2>&1
copy functions\admin-auth.js functions\core\ >nul 2>&1
copy functions\sitemaps.js functions\core\ >nul 2>&1
copy functions\resolutions.js functions\core\ >nul 2>&1
copy functions\polymarket.js functions\core\ >nul 2>&1
copy functions\media.js functions\core\ >nul 2>&1
copy functions\diagnostics.js functions\core\ >nul 2>&1
copy functions\divergence.js functions\core\ >nul 2>&1
copy functions\package.json functions\core\ >nul 2>&1
echo    Done

:: ============================================================
:: Step 4: Copy to INTEL
:: ============================================================
echo [Step 4/7] Setting up INTEL codebase...
echo    (RSS, telegram, OSINT, intel generation)

:: Intel modules
copy functions\utils.js functions\intel\ >nul 2>&1
copy functions\indicator-library.js functions\intel\ >nul 2>&1
copy functions\telegram-api.js functions\intel\ >nul 2>&1
copy functions\telegram-sources.js functions\intel\ >nul 2>&1
copy functions\osint.js functions\intel\ >nul 2>&1
copy functions\intel.js functions\intel\ >nul 2>&1
copy functions\indicators.js functions\intel\ >nul 2>&1
copy functions\reliability.js functions\intel\ >nul 2>&1
copy functions\rss-feeds.js functions\intel\ >nul 2>&1
copy functions\package.json functions\intel\ >nul 2>&1
echo    Done

:: ============================================================
:: Step 5: Copy to ANALYSIS
:: ============================================================
echo [Step 5/7] Setting up ANALYSIS codebase...
echo    (assessments, ensemble, calibration, alerts)

:: Analysis modules
copy functions\utils.js functions\analysis\ >nul 2>&1
copy functions\indicator-library.js functions\analysis\ >nul 2>&1
copy functions\reliability.js functions\analysis\ >nul 2>&1
copy functions\assessments.js functions\analysis\ >nul 2>&1
copy functions\ensemble.js functions\analysis\ >nul 2>&1
copy functions\calibration.js functions\analysis\ >nul 2>&1
copy functions\velocity.js functions\analysis\ >nul 2>&1
copy functions\causality.js functions\analysis\ >nul 2>&1
copy functions\montecarlo.js functions\analysis\ >nul 2>&1
copy functions\debiasing.js functions\analysis\ >nul 2>&1
copy functions\counterfactual.js functions\analysis\ >nul 2>&1
copy functions\alerts.js functions\analysis\ >nul 2>&1
copy functions\overrides.js functions\analysis\ >nul 2>&1
copy functions\assistant.js functions\analysis\ >nul 2>&1
copy functions\package.json functions\analysis\ >nul 2>&1
echo    Done

:: ============================================================
:: Step 6: Copy to SCRAPERS
:: ============================================================
echo [Step 6/7] Setting up SCRAPERS codebase...
echo    (daily scrapers, ISW, backfill)

:: Scrapers modules
copy functions\utils.js functions\scrapers\ >nul 2>&1
copy functions\indicator-library.js functions\scrapers\ >nul 2>&1
copy functions\reliability.js functions\scrapers\ >nul 2>&1
copy functions\scrapers.js functions\scrapers\ >nul 2>&1
copy functions\timestamps.js functions\scrapers\ >nul 2>&1
copy functions\telegram-sources.js functions\scrapers\ >nul 2>&1
copy functions\package.json functions\scrapers\ >nul 2>&1
echo    Done

:: ============================================================
:: Step 7: Install dependencies
:: ============================================================
echo [Step 7/7] Installing dependencies...
echo    This will take 5-10 minutes. Please wait.
echo.

echo    Installing core...
cd functions\core
call npm install --silent 2>nul
if %errorlevel% neq 0 echo    [!] core had npm warnings

echo    Installing intel...
cd ..\intel
call npm install --silent 2>nul
if %errorlevel% neq 0 echo    [!] intel had npm warnings

echo    Installing analysis...
cd ..\analysis
call npm install --silent 2>nul
if %errorlevel% neq 0 echo    [!] analysis had npm warnings

echo    Installing scrapers...
cd ..\scrapers
call npm install --silent 2>nul
if %errorlevel% neq 0 echo    [!] scrapers had npm warnings

cd ..\..

echo.
echo ==========================================
echo File Setup Complete!
echo ==========================================
echo.
echo NEXT STEPS:
echo.
echo 1. Copy the new index.js files (from downloads):
echo    copy index-core.js functions\core\index.js
echo    copy index-intel.js functions\intel\index.js
echo    copy index-analysis.js functions\analysis\index.js
echo    copy index-scrapers.js functions\scrapers\index.js
echo.
echo 2. Replace firebase.json:
echo    copy firebase-multicodebase.json firebase.json
echo.
echo 3. Deploy:
echo    deploy-codebases.bat
echo.
pause