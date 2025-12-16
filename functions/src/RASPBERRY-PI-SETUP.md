# Raspberry Pi Ingestion Auditor - Complete Setup Guide

This guide walks you through setting up a Raspberry Pi from scratch to monitor your ingestion system health.

---

## Table of Contents

1. [Hardware Requirements](#1-hardware-requirements)
2. [Initial Pi Setup](#2-initial-pi-setup)
3. [SSH and Network Configuration](#3-ssh-and-network-configuration)
4. [Install Node.js](#4-install-nodejs)
5. [Firebase Credentials](#5-firebase-credentials)
6. [Auditor Script Setup](#6-auditor-script-setup)
7. [Running as a Service](#7-running-as-a-service)
8. [Optional: Slack/Discord Alerts](#8-optional-slackdiscord-alerts)
9. [Verification & Testing](#9-verification--testing)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Hardware Requirements

**Minimum:**
- Raspberry Pi (any model - Pi Zero W, Pi 3, Pi 4, Pi 5 all work)
- MicroSD card (8GB+ recommended, 16GB ideal)
- Power supply (appropriate for your Pi model)
- Network connection (WiFi or Ethernet)

**Optional but recommended:**
- Case for the Pi
- Heatsinks (especially for Pi 4/5)

**You do NOT need:**
- Monitor/keyboard/mouse (we'll set up headless)
- External storage

---

## 2. Initial Pi Setup

### Step 2.1: Download Raspberry Pi Imager

On your computer (not the Pi), download and install:
- **Raspberry Pi Imager**: https://www.raspberrypi.com/software/

### Step 2.2: Flash the SD Card

1. Insert your MicroSD card into your computer
2. Open Raspberry Pi Imager
3. Click **"Choose OS"** → **"Raspberry Pi OS (other)"** → **"Raspberry Pi OS Lite (64-bit)"**
   - We use Lite because we don't need a desktop
4. Click **"Choose Storage"** → Select your SD card
5. Click the **gear icon (⚙️)** for advanced options:

   ```
   ✅ Set hostname: ingestion-auditor
   ✅ Enable SSH: Use password authentication
   ✅ Set username and password:
      Username: pi
      Password: [choose something secure]
   ✅ Configure wireless LAN:
      SSID: [your WiFi network name]
      Password: [your WiFi password]
      Country: US (or your country)
   ✅ Set locale settings:
      Time zone: [your timezone]
      Keyboard layout: us
   ```

6. Click **"Save"** then **"Write"**
7. Wait for it to complete (~5-10 minutes)

### Step 2.3: First Boot

1. Remove the SD card from your computer
2. Insert it into the Raspberry Pi
3. Plug in power
4. Wait 2-3 minutes for first boot

---

## 3. SSH and Network Configuration

### Step 3.1: Find Your Pi's IP Address

From your computer, try:

**Option A: Using hostname (easiest)**
```bash
ping ingestion-auditor.local
```

**Option B: Check your router's admin page**
- Look for a device named "ingestion-auditor"

**Option C: Use nmap (if you have it)**
```bash
nmap -sn 192.168.1.0/24 | grep -i raspberry
```

### Step 3.2: SSH into the Pi

```bash
ssh pi@ingestion-auditor.local
# Or use the IP address:
ssh pi@192.168.1.XXX
```

Enter the password you set in Step 2.2.

### Step 3.3: Update the System

```bash
sudo apt update && sudo apt upgrade -y
```

This takes 5-10 minutes. Let it complete.

### Step 3.4: (Optional) Set Static IP

If you want a fixed IP address:

```bash
sudo nano /etc/dhcpcd.conf
```

Add at the bottom:
```
interface wlan0
static ip_address=192.168.1.100/24
static routers=192.168.1.1
static domain_name_servers=8.8.8.8 8.8.4.4
```

Replace `192.168.1.100` with your desired IP and `192.168.1.1` with your router's IP.

Save: `Ctrl+X`, then `Y`, then `Enter`

```bash
sudo reboot
```

Wait 1 minute, then SSH again using the new IP.

---

## 4. Install Node.js

### Step 4.1: Install Node.js 20 LTS

```bash
# Install nvm (Node Version Manager)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash

# Reload shell
source ~/.bashrc

# Install Node.js 20 LTS
nvm install 20

# Verify installation
node --version   # Should show v20.x.x
npm --version    # Should show 10.x.x
```

---

## 5. Firebase Credentials

### Step 5.1: Generate Service Account Key

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Click the **gear icon** → **Project settings**
4. Go to **Service accounts** tab
5. Click **"Generate new private key"**
6. Click **"Generate key"** - this downloads a JSON file

### Step 5.2: Transfer Credentials to Pi

**Option A: Using SCP (from your computer)**
```bash
scp ~/Downloads/your-project-firebase-adminsdk-xxxxx.json pi@ingestion-auditor.local:~/serviceAccountKey.json
```

**Option B: Using nano (manual paste)**

On the Pi:
```bash
nano ~/serviceAccountKey.json
```
- Open the downloaded JSON file on your computer
- Copy all contents
- Paste into the nano editor on Pi
- Save: `Ctrl+X`, then `Y`, then `Enter`

### Step 5.3: Secure the Credentials File

```bash
chmod 600 ~/serviceAccountKey.json
```

---

## 6. Auditor Script Setup

### Step 6.1: Create Project Directory

```bash
mkdir ~/ingestion-auditor
cd ~/ingestion-auditor
```

### Step 6.2: Initialize npm Project

```bash
npm init -y
```

### Step 6.3: Install Dependencies

```bash
npm install firebase-admin node-cron
```

### Step 6.4: Create the Auditor Script

```bash
nano auditor.js
```

Paste this entire script:

```javascript
/**
 * INGESTION AUDITOR
 * 
 * Runs on Raspberry Pi, monitors Firebase ingestion health.
 * Read-only - never writes to production data paths.
 * 
 * Checks every hour:
 * 1. Category freshness (wire, news, analysis, telegram)
 * 2. Tier1 source presence
 * 3. Assessment evidence pack sanity
 */

const admin = require('firebase-admin');
const cron = require('node-cron');

// ============================================
// CONFIGURATION
// ============================================

const CONFIG = {
  // Firebase
  databaseURL: 'https://YOUR-PROJECT-ID.firebaseio.com',  // ← CHANGE THIS
  
  // Categories to monitor
  categories: ['wire', 'news', 'analysis', 'telegram'],
  
  // Thresholds
  minArticlesForAssessment: 6,
  staleBufferMs: 4 * 60 * 60 * 1000,  // 4 hours extra buffer
  
  // Alerting (optional)
  alertWebhook: process.env.ALERT_WEBHOOK || null,
  
  // How often to check (cron expression)
  checkSchedule: '0 * * * *',  // Every hour at :00
};

// ============================================
// INITIALIZE FIREBASE
// ============================================

const serviceAccount = require('/home/pi/serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: CONFIG.databaseURL
});

const db = admin.database();

// ============================================
// ALERTING
// ============================================

async function sendAlert(message, severity = 'warning') {
  const timestamp = new Date().toISOString();
  const prefix = severity === 'critical' ? '🚨 CRITICAL' : '⚠️ WARNING';
  
  console.error(`${prefix}: ${message}`);
  
  // Write to Firebase audit log
  await db.ref('system/pi_audit/alerts').push({
    timestamp: Date.now(),
    message,
    severity
  });
  
  // Send to webhook if configured
  if (CONFIG.alertWebhook) {
    try {
      const fetch = (await import('node-fetch')).default;
      await fetch(CONFIG.alertWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `${prefix}: ${message}`,
          timestamp
        })
      });
    } catch (e) {
      console.error('Failed to send webhook alert:', e.message);
    }
  }
}

// ============================================
// HEALTH CHECKS
// ============================================

async function checkCategoryHealth() {
  const now = Date.now();
  const issues = [];
  const status = {};
  
  for (const category of CONFIG.categories) {
    try {
      const snap = await db.ref(`system/ingestion/lastRunByCategory/${category}`).once('value');
      const data = snap.val();
      
      if (!data) {
        issues.push(`${category}: Never run`);
        status[category] = { status: 'never_run', stale: true };
        continue;
      }
      
      const staleAfter = data.staleAfterMs || (28 * 60 * 60 * 1000);
      const isStale = (now - data.timestamp) > staleAfter;
      const ageHours = Math.round((now - data.timestamp) / (1000 * 60 * 60) * 10) / 10;
      
      status[category] = {
        status: data.status,
        ageHours,
        stale: isStale,
        articlesIngested: data.articlesIngested
      };
      
      if (isStale) {
        issues.push(`${category}: STALE (${ageHours}h old, limit ${Math.round(staleAfter / (1000 * 60 * 60))}h)`);
      }
      
      if (data.status === 'failed') {
        issues.push(`${category}: FAILED - ${data.lastError || 'unknown error'}`);
      }
      
      if (data.status === 'low_coverage') {
        issues.push(`${category}: LOW COVERAGE (${data.averageCoverage || 'unknown'})`);
      }
      
      if (data.status === 'empty') {
        issues.push(`${category}: EMPTY (0 articles)`);
      }
      
    } catch (e) {
      issues.push(`${category}: Check failed - ${e.message}`);
      status[category] = { status: 'error', error: e.message };
    }
  }
  
  return { issues, status };
}

async function checkTier1Presence() {
  const now = Date.now();
  
  try {
    const healthSnap = await db.ref('system/ingestion/healthSummary/latest').once('value');
    const health = healthSnap.val();
    
    if (!health) {
      return { present: false, reason: 'No health summary found' };
    }
    
    if (!health.tier1Present) {
      return { present: false, reason: 'tier1Present is false' };
    }
    
    // Double-check by looking at wire and analysis categories
    const wireSnap = await db.ref('system/ingestion/lastRunByCategory/wire').once('value');
    const analysisSnap = await db.ref('system/ingestion/lastRunByCategory/analysis').once('value');
    
    const wire = wireSnap.val();
    const analysis = analysisSnap.val();
    
    const wireOk = wire && 
      wire.status === 'success' && 
      wire.articlesIngested > 0 &&
      (now - wire.timestamp) < (wire.staleAfterMs || 28 * 60 * 60 * 1000);
      
    const analysisOk = analysis && 
      analysis.status === 'success' && 
      analysis.articlesIngested > 0 &&
      (now - analysis.timestamp) < (analysis.staleAfterMs || 28 * 60 * 60 * 1000);
    
    return { 
      present: wireOk || analysisOk,
      wireOk,
      analysisOk
    };
    
  } catch (e) {
    return { present: false, reason: e.message };
  }
}

async function checkContentChurn() {
  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;
  
  try {
    // Check if new articles appeared in last 24h
    const recentSnap = await db.ref('articles')
      .orderByChild('fetchedAt')
      .startAt(dayAgo)
      .once('value');
    
    const recentCount = recentSnap.numChildren();
    
    if (recentCount === 0) {
      return { stuck: true, reason: 'No new articles in 24h', newArticles: 0 };
    }
    
    // Check region diversity - are we getting articles for multiple regions?
    const regions = new Set();
    recentSnap.forEach(child => {
      const article = child.val();
      if (article.regions) {
        article.regions.forEach(r => regions.add(r));
      }
    });
    
    if (regions.size < 2) {
      return { 
        stuck: false, 
        warning: `Only ${regions.size} region(s) in last 24h: ${[...regions].join(', ')}`,
        newArticles: recentCount,
        regions: [...regions]
      };
    }
    
    return { stuck: false, newArticles: recentCount, regions: [...regions] };
    
  } catch (e) {
    return { stuck: false, error: e.message };
  }
}

async function checkRecentAssessments() {
  const issues = [];
  
  try {
    // Sample last few assessments
    const regionsSnap = await db.ref('assessmentHistory').limitToLast(3).once('value');
    const regions = regionsSnap.val();
    
    if (!regions) {
      return { issues: ['No assessment history found'], checked: 0 };
    }
    
    let checked = 0;
    
    for (const [region, markets] of Object.entries(regions)) {
      for (const [marketId, history] of Object.entries(markets as any)) {
        const assessments = Object.values(history as any);
        const latest = assessments[assessments.length - 1] as any;
        
        if (!latest) continue;
        checked++;
        
        if (latest.articlesUsed < CONFIG.minArticlesForAssessment) {
          issues.push(`Assessment ${region}/${marketId}: Only ${latest.articlesUsed} articles (min ${CONFIG.minArticlesForAssessment})`);
        }
        
        // Check if confidence was degraded
        if (latest.confidence === 'low' && latest._audit?.ingestionDegraded) {
          issues.push(`Assessment ${region}/${marketId}: Confidence degraded due to ingestion issues`);
        }
      }
    }
    
    return { issues, checked };
    
  } catch (e) {
    return { issues: [`Assessment check failed: ${e.message}`], checked: 0 };
  }
}

// ============================================
// MAIN HEALTH CHECK
// ============================================

async function runHealthCheck() {
  const startTime = Date.now();
  console.log(`\n${'='.repeat(60)}`);
  console.log(`[${new Date().toISOString()}] Running health check...`);
  console.log('='.repeat(60));
  
  const allIssues = [];
  
  // Check 1: Category health
  console.log('\n📊 Checking category health...');
  const { issues: categoryIssues, status: categoryStatus } = await checkCategoryHealth();
  allIssues.push(...categoryIssues);
  
  for (const [cat, stat] of Object.entries(categoryStatus)) {
    const icon = stat.stale || stat.status === 'failed' ? '❌' : '✅';
    console.log(`  ${icon} ${cat}: ${stat.status} (${stat.ageHours || '?'}h ago, ${stat.articlesIngested || 0} articles)`);
  }
  
  // Check 2: Tier1 presence
  console.log('\n🏆 Checking tier1 presence...');
  const tier1 = await checkTier1Presence();
  if (!tier1.present) {
    allIssues.push(`Tier1 missing: ${tier1.reason || 'No fresh tier1 sources'}`);
    console.log(`  ❌ Tier1: MISSING (${tier1.reason})`);
  } else {
    console.log(`  ✅ Tier1: Present (wire: ${tier1.wireOk ? 'OK' : 'NO'}, analysis: ${tier1.analysisOk ? 'OK' : 'NO'})`);
  }
  
  // Check 3: Content churn (stuck detection)
  console.log('\n🔄 Checking content churn...');
  const churn = await checkContentChurn();
  if (churn.stuck) {
    allIssues.push(`System stuck: ${churn.reason}`);
    console.log(`  ❌ Churn: STUCK - ${churn.reason}`);
  } else if (churn.warning) {
    allIssues.push(churn.warning);
    console.log(`  ⚠️ Churn: ${churn.newArticles} articles, but ${churn.warning}`);
  } else if (churn.error) {
    console.log(`  ⚠️ Churn: Check failed - ${churn.error}`);
  } else {
    console.log(`  ✅ Churn: ${churn.newArticles} new articles, ${churn.regions?.length || 0} regions`);
  }
  
  // Check 4: Recent assessments
  console.log('\n📝 Checking recent assessments...');
  const { issues: assessmentIssues, checked } = await checkRecentAssessments();
  allIssues.push(...assessmentIssues);
  if (assessmentIssues.length === 0) {
    console.log(`  ✅ Assessments: ${checked} checked, all OK`);
  } else {
    for (const issue of assessmentIssues) {
      console.log(`  ❌ ${issue}`);
    }
  }
  
  // Write audit log
  const auditEntry = {
    timestamp: Date.now(),
    durationMs: Date.now() - startTime,
    issuesFound: allIssues.length,
    issues: allIssues.length > 0 ? allIssues : null,
    categoryStatus,
    tier1Present: tier1.present
  };
  
  await db.ref('system/pi_audit/latest').set(auditEntry);
  await db.ref(`system/pi_audit/history/${new Date().toISOString().split('T')[0]}`).push(auditEntry);
  
  // Summary
  console.log('\n' + '='.repeat(60));
  if (allIssues.length === 0) {
    console.log('✅ ALL CHECKS PASSED');
  } else {
    console.log(`❌ ${allIssues.length} ISSUE(S) FOUND:`);
    for (const issue of allIssues) {
      console.log(`   • ${issue}`);
    }
    
    // Send alert for critical issues
    const criticalIssues = allIssues.filter(i => 
      i.includes('FAILED') || 
      i.includes('Tier1 missing') ||
      i.includes('Never run')
    );
    
    if (criticalIssues.length > 0) {
      await sendAlert(`Ingestion issues detected:\n${criticalIssues.join('\n')}`, 'critical');
    } else if (allIssues.length > 0) {
      await sendAlert(`Ingestion warnings:\n${allIssues.join('\n')}`, 'warning');
    }
  }
  console.log('='.repeat(60) + '\n');
  
  return allIssues;
}

// ============================================
// STARTUP
// ============================================

async function main() {
  console.log('🔍 Ingestion Auditor Starting...');
  console.log(`   Database: ${CONFIG.databaseURL}`);
  console.log(`   Schedule: ${CONFIG.checkSchedule}`);
  console.log(`   Webhook:  ${CONFIG.alertWebhook ? 'Configured' : 'Not configured'}`);
  console.log('');
  
  // Run immediately on startup
  await runHealthCheck();
  
  // Schedule hourly checks
  cron.schedule(CONFIG.checkSchedule, () => {
    runHealthCheck().catch(console.error);
  });
  
  console.log('📅 Scheduled hourly health checks. Press Ctrl+C to stop.\n');
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down auditor...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n👋 Received SIGTERM, shutting down...');
  process.exit(0);
});

// Start
main().catch(console.error);
```

Save: `Ctrl+X`, then `Y`, then `Enter`

### Step 6.5: Configure Your Firebase URL

Edit the script to add your Firebase database URL:

```bash
nano auditor.js
```

Find this line near the top:
```javascript
databaseURL: 'https://YOUR-PROJECT-ID.firebaseio.com',  // ← CHANGE THIS
```

Change it to your actual Firebase URL (find it in Firebase Console → Realtime Database).

Save: `Ctrl+X`, then `Y`, then `Enter`

### Step 6.6: Test the Script

```bash
cd ~/ingestion-auditor
node auditor.js
```

You should see output like:
```
🔍 Ingestion Auditor Starting...
   Database: https://your-project.firebaseio.com
   Schedule: 0 * * * *
   Webhook:  Not configured

============================================================
[2024-12-15T12:00:00.000Z] Running health check...
============================================================

📊 Checking category health...
  ✅ wire: success (2.5h ago, 15 articles)
  ✅ news: success (2.0h ago, 12 articles)
  ✅ analysis: success (1.5h ago, 3 articles)
  ✅ telegram: success (1.5h ago, 45 articles)

🏆 Checking tier1 presence...
  ✅ Tier1: Present (wire: OK, analysis: OK)

📝 Checking recent assessments...
  ✅ Assessments: 5 checked, all OK

============================================================
✅ ALL CHECKS PASSED
============================================================

📅 Scheduled hourly health checks. Press Ctrl+C to stop.
```

Press `Ctrl+C` to stop the test.

---

## 7. Running as a Service

We'll use PM2 to keep the script running even after reboot.

### Step 7.1: Install PM2

```bash
npm install -g pm2
```

### Step 7.2: Start the Auditor

```bash
cd ~/ingestion-auditor
pm2 start auditor.js --name "ingestion-auditor"
```

### Step 7.3: Verify It's Running

```bash
pm2 status
```

You should see:
```
┌─────┬──────────────────────┬─────────────┬─────────┬─────────┬──────────┐
│ id  │ name                 │ namespace   │ version │ mode    │ pid      │
├─────┼──────────────────────┼─────────────┼─────────┼─────────┼──────────┤
│ 0   │ ingestion-auditor    │ default     │ 1.0.0   │ fork    │ 1234     │
└─────┴──────────────────────┴─────────────┴─────────┴─────────┴──────────┘
```

### Step 7.4: View Logs

```bash
pm2 logs ingestion-auditor
```

Or follow logs in real-time:
```bash
pm2 logs ingestion-auditor --lines 100
```

### Step 7.5: Auto-Start on Boot

```bash
pm2 startup
```

This will output a command like:
```
sudo env PATH=$PATH:/home/pi/.nvm/versions/node/v20.10.0/bin pm2 startup systemd -u pi --hp /home/pi
```

**Copy and run that exact command** (yours will be slightly different).

Then save the current PM2 process list:
```bash
pm2 save
```

### Step 7.6: Test Reboot Persistence

```bash
sudo reboot
```

Wait 2 minutes, then SSH back in and verify:
```bash
pm2 status
```

The auditor should be running automatically.

---

## 8. Optional: Slack/Discord Alerts

### For Slack:

1. Go to https://api.slack.com/apps
2. Create a new app → "From scratch"
3. Go to "Incoming Webhooks" → Enable
4. Click "Add New Webhook to Workspace"
5. Select a channel
6. Copy the webhook URL

### For Discord:

1. In your Discord server, go to Server Settings → Integrations
2. Click "Webhooks" → "New Webhook"
3. Copy the webhook URL

### Configure the Auditor:

```bash
# Set the webhook URL as an environment variable
pm2 stop ingestion-auditor
export ALERT_WEBHOOK="https://hooks.slack.com/services/YOUR/WEBHOOK/URL"
pm2 start auditor.js --name "ingestion-auditor" --update-env
pm2 save
```

Or edit the script directly to hardcode it (less secure but simpler).

---

## 9. Verification & Testing

### Test Alert Delivery

You can manually trigger a test by temporarily breaking something:

```bash
# SSH into Pi
pm2 logs ingestion-auditor --lines 50
```

Then in another terminal, manually set a failure state in Firebase:
```javascript
// In Firebase Console → Realtime Database
// Temporarily set:
// system/ingestion/lastRunByCategory/wire/status = "failed"
```

The next hourly check (or restart the auditor) should trigger an alert.

### Check Firebase Audit Logs

In Firebase Console → Realtime Database, look at:
- `system/pi_audit/latest` - Most recent check result
- `system/pi_audit/alerts` - Alert history
- `system/pi_audit/history/YYYY-MM-DD` - Daily check history

---

## 10. Troubleshooting

### "Permission denied" errors
```bash
# Check credentials file permissions
ls -la ~/serviceAccountKey.json
# Should show: -rw------- pi pi

# If not:
chmod 600 ~/serviceAccountKey.json
```

### "Module not found" errors
```bash
cd ~/ingestion-auditor
npm install
```

### PM2 won't start on boot
```bash
# Re-run the startup command
pm2 unstartup
pm2 startup
# Run the command it outputs
pm2 save
```

### Can't connect to Firebase
1. Check your database URL is correct
2. Check your service account has "Firebase Realtime Database Admin" role
3. Test with: `curl https://YOUR-PROJECT.firebaseio.com/.json`

### High CPU/Memory usage
```bash
pm2 monit
```

The auditor should use <1% CPU and <50MB RAM. If higher, there's a bug.

### Check logs for errors
```bash
pm2 logs ingestion-auditor --err --lines 100
```

---

## Summary

| Component | Location |
|-----------|----------|
| Service account | `~/serviceAccountKey.json` |
| Project directory | `~/ingestion-auditor/` |
| Main script | `~/ingestion-auditor/auditor.js` |
| PM2 process | `ingestion-auditor` |
| Firebase audit logs | `system/pi_audit/*` |

| Command | Purpose |
|---------|---------|
| `pm2 status` | Check if auditor is running |
| `pm2 logs ingestion-auditor` | View recent logs |
| `pm2 restart ingestion-auditor` | Restart the auditor |
| `pm2 stop ingestion-auditor` | Stop the auditor |
| `pm2 start ingestion-auditor` | Start the auditor |

---

## What the Pi Monitors

| Check | What It Means |
|-------|---------------|
| **Category Staleness** | Each ingestion category (wire/news/analysis/telegram) ran recently |
| **Category Status** | No failures or low coverage |
| **Tier1 Presence** | Wire services OR analysis sources have fresh data |
| **Assessment Sanity** | Assessments have ≥6 articles in evidence pack |

The Pi is **read-only** - it never modifies your production data, only reads health status and writes to its own audit log (`system/pi_audit/*`).
