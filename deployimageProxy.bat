@echo off
title Deploy imageProxy
echo ============================
echo 🖼️ Deploying imageProxy...
echo ============================

set PROJECT_ID=anrtestmap

gcloud functions deploy imageProxy ^
  --project=%PROJECT_ID% ^
  --region=us-central1 ^
  --runtime=nodejs22 ^
  --trigger-http ^
  --entry-point=imageProxy ^
  --allow-unauthenticated

if %errorlevel% neq 0 (
  echo ❌ Deployment failed for imageProxy.
) else (
  echo ✅ Successfully deployed imageProxy!
)

pause
