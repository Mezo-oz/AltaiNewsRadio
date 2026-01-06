// ============================================================
// telegram-auth.js - ONE-TIME LOCAL SETUP
// Run this on your PC to generate a session string
// Then save the session string to Firebase Secrets
// ============================================================

const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const readline = require("readline");

// Your Telegram API credentials (from my.telegram.org)
const API_ID = 30518787;
const API_HASH = "1aac430e6f8ed38349a54acd1564d4ca";

// Start with empty session
const stringSession = new StringSession("");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

async function main() {
  console.log("============================================");
  console.log("   TELEGRAM SESSION GENERATOR");
  console.log("   For Altai Intelligence Engine");
  console.log("============================================\n");

  const client = new TelegramClient(stringSession, API_ID, API_HASH, {
    connectionRetries: 5,
  });

  await client.start({
    phoneNumber: async () => await prompt("Enter your phone number (with country code, e.g. +1234567890): "),
    password: async () => await prompt("Enter your 2FA password (if enabled, otherwise press Enter): "),
    phoneCode: async () => await prompt("Enter the code you received: "),
    onError: (err) => console.log("Error:", err),
  });

  console.log("\n============================================");
  console.log("✅ AUTHENTICATION SUCCESSFUL!");
  console.log("============================================\n");
  
  const sessionString = client.session.save();
  
  console.log("📋 YOUR SESSION STRING (copy this entire string):\n");
  console.log("─".repeat(50));
  console.log(sessionString);
  console.log("─".repeat(50));
  
  console.log("\n📝 NEXT STEPS:");
  console.log("1. Copy the session string above");
  console.log("2. Go to Firebase Console → Realtime Database");
  console.log("3. Create path: config/telegram_session");
  console.log("4. Paste the session string as the value");
  console.log("5. Or use the Admin Dashboard → Telegram tab to save it");
  console.log("\n⚠️  KEEP THIS SESSION STRING PRIVATE!");
  console.log("    Anyone with it can access your Telegram account.\n");

  // Test connection by fetching one channel
  console.log("🧪 Testing connection by reading @rybar...");
  try {
    const channel = await client.getEntity("rybar");
    const messages = await client.getMessages(channel, { limit: 1 });
    if (messages.length > 0) {
      console.log(`✅ Successfully read from @rybar: "${messages[0].message?.substring(0, 50)}..."`);
    }
  } catch (err) {
    console.log("⚠️  Could not read test channel:", err.message);
  }

  await client.disconnect();
  rl.close();
  
  console.log("\n🎉 Done! You can now close this window.");
}

main().catch(console.error);