@echo off
echo ===============================================
echo 🔧 Repairing and Deploying Firebase Functions...
echo ===============================================

:: Navigate to your Firebase functions directory
cd /d "C:\Users\Mezooz\anrtestproject\functions"

echo.
echo 🧹 Cleaning old dependencies...
rmdir /s /q node_modules
del /f /q package-lock.json

echo.
echo 📦 Reinstalling dependencies...
call npm install

if %errorlevel% neq 0 (
  echo ❌ NPM install failed. Please check for errors above.
  pause
  exit /b %errorlevel%
)

echo.
echo 🔍 Checking installed dependencies...
call npm ls --depth=0

echo.
echo 🚀 Deploying functions to Firebase...
firebase deploy --only functions

if %errorlevel% neq 0 (
  echo ❌ Deployment failed. Please check the Firebase logs for details.
  pause
  exit /b %errorlevel%
)

echo.
echo ✅ All done! Your Firebase functions are up-to-date.
pause
