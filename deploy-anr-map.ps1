# ============================================
# ANR Live Map - Full Firebase + Cloud Functions Deployment
# ============================================
# Author: ChatGPT
# Description: Automates Firebase + GCloud deployment on Windows
# ============================================

# ---- CONFIG ----
$PROJECT_ID = "anrtestmap"
$PROJECT_DIR = "C:\Users\Mezooz\anrtestproject"
$FUNCTIONS_DIR = "$PROJECT_DIR\functions"
$LOGS_DIR = "$PROJECT_DIR\logs"
$SITE_URL = "https://anrtestmap.web.app"

# ---- Setup ----
if (!(Test-Path $LOGS_DIR)) {
    New-Item -ItemType Directory -Force -Path $LOGS_DIR | Out-Null
}
$DATE = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$LOG_FILE = "$LOGS_DIR\deploy_$DATE.log"

Write-Host "🚀 Starting ANR Live Map Deployment..." -ForegroundColor Cyan
Write-Host "📄 Logs will be saved to: $LOG_FILE"

# Redirect all output to log
Start-Transcript -Path $LOG_FILE -Append

# ---- Firebase + GCloud Auth ----
Write-Host "`n🔐 Authenticating with Firebase and GCloud..." -ForegroundColor Yellow
firebase login
gcloud auth login
gcloud config set project $PROJECT_ID

# ---- Cleanup ----
Write-Host "`n🧹 Cleaning previous builds..." -ForegroundColor Yellow
if (Test-Path "$FUNCTIONS_DIR\node_modules") {
    Remove-Item -Recurse -Force "$FUNCTIONS_DIR\node_modules"
}
npm cache clean --force

# ---- Install Dependencies ----
Write-Host "`n📦 Installing dependencies..." -ForegroundColor Yellow
Set-Location $FUNCTIONS_DIR
npm install

# ---- Deploy Functions ----
Write-Host "`n☁️ Deploying Cloud Functions..." -ForegroundColor Yellow
firebase deploy --only functions --project $PROJECT_ID

# ---- Deploy Hosting ----
Write-Host "`n🌐 Deploying Firebase Hosting..." -ForegroundColor Yellow
firebase deploy --only hosting --project $PROJECT_ID

# ---- Completion ----
Write-Host "`n✅ Deployment Complete!" -ForegroundColor Green
Write-Host "📄 Log file saved at: $LOG_FILE"
Write-Host "🌍 Opening your live site: $SITE_URL"

# Open the live Firebase site automatically
Start-Process $SITE_URL

Stop-Transcript
