@echo off
title Deploy autoProxyImages
echo ======================================
echo 🔄 Deploying autoProxyImages function...
echo ======================================

set PROJECT_ID=anrtestmap

gcloud functions deploy autoProxyImages ^
  --project=%PROJECT_ID% ^
  --region=us-central1 ^
  --runtime=nodejs22 ^
  --trigger-http ^
  --entry-point=autoProxyImages ^
  --allow-unauthenticated=false

if %errorlevel% neq 0 (
  echo ❌ Deployment failed for autoProxyImages.
) else (
  echo ✅ Successfully deployed autoProxyImages!
)

pause
