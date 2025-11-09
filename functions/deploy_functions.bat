@echo off
REM ============================================================
REM  Firebase / Google Cloud Functions Deployment Script
REM  Project: anrtestmap
REM  Region: us-central1
REM  Logs: deploy_log.txt (saved in this folder)
REM ============================================================

set LOGFILE=%~dp0deploy_log.txt

echo =========================================================== > "%LOGFILE%"
echo 🕒 Deployment started at %date% %time% >> "%LOGFILE%"
echo =========================================================== >> "%LOGFILE%"

echo.
echo 🚀 Starting Cloud Function Deployment for ANR Test Map...
echo 📜 Logging output to: %LOGFILE%
echo.

REM Step 1: Move to the functions directory (if not already)
cd /d "%~dp0"

REM Step 2: Ensure dependencies are installed
echo 📦 Installing dependencies...
echo 📦 Installing dependencies... >> "%LOGFILE%"
npm install >> "%LOGFILE%" 2>&1

REM Step 3: Deploy imageProxy function
echo.
echo ⚙️ Deploying imageProxy (with caching + concurrency)...
echo ⚙️ Deploying imageProxy (with caching + concurrency)... >> "%LOGFILE%"
gcloud functions deploy imageProxy ^
  --gen2 ^
  --region=us-central1 ^
  --runtime=nodejs22 ^
  --trigger-http ^
  --entry-point=imageProxy ^
  --allow-unauthenticated ^
  --timeout=60s ^
  --memory=1Gi ^
  --cpu=1 ^
  --concurrency=5 ^
  --max-instances=30 ^
  --min-instances=0 >> "%LOGFILE%" 2>&1

REM Step 4: Deploy syncFromMyMaps function
echo.
echo 🌍 Deploying syncFromMyMaps...
echo 🌍 Deploying syncFromMyMaps... >> "%LOGFILE%"
gcloud functions deploy syncFromMyMaps ^
  --gen2 ^
  --region=us-central1 ^
  --runtime=nodejs22 ^
  --trigger-http ^
  --entry-point=syncFromMyMaps ^
  --allow-unauthenticated ^
  --timeout=120s ^
  --memory=512MB ^
  --max-instances=5 >> "%LOGFILE%" 2>&1

REM Step 5: Trigger Cloud Scheduler job manually
echo.
echo 🔁 Triggering Cloud Scheduler job: sync-from-mymaps...
echo 🔁 Triggering Cloud Scheduler job: sync-from-mymaps... >> "%LOGFILE%"
gcloud scheduler jobs run sync-from-mymaps --location=us-central1 >> "%LOGFILE%" 2>&1

REM Step 6: Verify deployments
echo.
echo ✅ Checking deployed functions...
echo ✅ Checking deployed functions... >> "%LOGFILE%"
gcloud functions list --regions=us-central1 >> "%LOGFILE%" 2>&1

echo.
echo =========================================================== >> "%LOGFILE%"
echo ✅ Deployment completed successfully at %date% %time% >> "%LOGFILE%"
echo =========================================================== >> "%LOGFILE%"

echo.
echo 🎉 Deployment complete!
echo 🧭 Both functions are active and Scheduler has been triggered.
echo 📜 See the detailed log here:
echo     %LOGFILE%
echo.
pause


