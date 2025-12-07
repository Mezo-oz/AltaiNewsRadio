@echo off
setlocal enabledelayedexpansion

echo ==========================================
echo TypeScript Migration Setup
echo ==========================================
echo.

cd /d C:\Users\Mezooz\anrtestproject

:: ============================================================
:: Step 1: Backup
:: ============================================================
echo [Step 1/6] Creating backup...
if not exist "backup-before-ts" mkdir backup-before-ts
xcopy functions backup-before-ts\functions\ /E /I /Y >nul 2>&1
copy firebase.json backup-before-ts\ >nul 2>&1
echo    Backup created in backup-before-ts\

:: ============================================================
:: Step 2: Create directory structure
:: ============================================================
echo [Step 2/6] Creating TypeScript directory structure...
mkdir functions\src 2>nul
mkdir functions\src\types 2>nul
mkdir functions\src\utils 2>nul
mkdir functions\src\validation 2>nul
mkdir functions\src\modules 2>nul
echo    Created src\ directories

:: ============================================================
:: Step 3: Copy TypeScript files
:: ============================================================
echo [Step 3/6] Copying TypeScript source files...
echo    You need to manually copy these files from the migration package:
echo.
echo    tsconfig.json      -> functions\tsconfig.json
echo    package.json       -> functions\package.json  
echo    src\types\index.ts -> functions\src\types\index.ts
echo    src\utils\index.ts -> functions\src\utils\index.ts
echo    src\validation\schemas.ts -> functions\src\validation\schemas.ts
echo    src\modules\health.ts -> functions\src\modules\health.ts
echo    src\modules\ensemble.ts -> functions\src\modules\ensemble.ts
echo    src\index.ts       -> functions\src\index.ts
echo.
pause

:: ============================================================
:: Step 4: Install dependencies
:: ============================================================
echo [Step 4/6] Installing TypeScript dependencies...
cd functions
call npm install >nul 2>&1
if %errorlevel% neq 0 (
    echo    [!] npm install had warnings - this is usually OK
) else (
    echo    Dependencies installed
)

:: ============================================================
:: Step 5: Build TypeScript
:: ============================================================
echo [Step 5/6] Building TypeScript...
call npm run build
if %errorlevel% neq 0 (
    echo    [!] Build failed - check for TypeScript errors
    pause
    exit /b 1
)
echo    Build successful - lib\ directory created

:: ============================================================
:: Step 6: Verify
:: ============================================================
echo [Step 6/6] Verifying setup...
if exist "lib\index.js" (
    echo    OK: lib\index.js exists
) else (
    echo    ERROR: lib\index.js not found
)

cd ..

echo.
echo ==========================================
echo Setup Complete!
echo ==========================================
echo.
echo Next steps:
echo 1. Review the compiled output in functions\lib\
echo 2. Test locally: firebase emulators:start --only functions
echo 3. Deploy: firebase deploy --only functions
echo.
echo To migrate more JS modules to TS:
echo 1. Create functions\src\modules\[name].ts
echo 2. Import and export from functions\src\index.ts
echo 3. Run: cd functions ^&^& npm run build
echo.
pause
