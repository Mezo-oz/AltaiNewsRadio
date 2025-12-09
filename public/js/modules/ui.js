/**
 * UI Module
 * Sidebar, sync indicator, modals, and general UI interactions
 */

// State
let lastSeenTimestamp = Number(localStorage.getItem("lastSeenUpdates") || 0);
let notificationPending = false;
let lastSync = null;

/**
 * Initialize sidebar interactions
 */
export function initSidebar() {
  const legendEl = document.getElementById('legend');
  const polyPanel = document.getElementById('polymarketPanel');
  const sidebarItems = document.querySelectorAll('.sidebar-item');
  
  if (!legendEl || !polyPanel) return;
  
  // Close both at start
  legendEl.classList.remove('open');
  polyPanel.classList.remove('open');
  
  // Sidebar click logic
  sidebarItems.forEach(item => {
    item.addEventListener('click', () => {
      const panel = item.dataset.panel;
      
      if (panel === 'updates') {
        const isOpen = legendEl.classList.contains('open');
        
        if (isOpen) {
          legendEl.classList.remove('open', 'expanded');
          item.classList.remove('active');
        } else {
          legendEl.classList.add('open');
          item.classList.add('active');
          userOpenedUpdatesPanel();
        }
      }
      
      if (panel === 'polymarket') {
        const pmOpen = polyPanel.classList.contains('open');
        
        if (pmOpen) {
          polyPanel.classList.remove('open', 'expanded');
          item.classList.remove('active');
        } else {
          polyPanel.classList.add('open');
          item.classList.add('active');
        }
      }
    });
  });
  
  // Close buttons
  const legendCloseBtn = document.getElementById('legendClose');
  if (legendCloseBtn) {
    legendCloseBtn.addEventListener('click', () => {
      legendEl.classList.remove('open', 'expanded');
      document.querySelector('[data-panel="updates"]')?.classList.remove('active');
    });
  }
  
  // Toggle/expand buttons
  const togglePanelBtn = document.getElementById('togglePanel');
  const expandPanelBtn = document.getElementById('expandPanel');
  
  if (togglePanelBtn) {
    togglePanelBtn.addEventListener('click', () => {
      polyPanel.classList.remove('open', 'expanded');
      document.querySelector('[data-panel="polymarket"]')?.classList.remove('active');
    });
  }
  
  if (expandPanelBtn) {
    expandPanelBtn.addEventListener('click', () => {
      polyPanel.classList.toggle('expanded');
    });
  }
}

/**
 * User opened updates panel - mark as seen
 */
export function userOpenedUpdatesPanel() {
  lastSeenTimestamp = Date.now();
  localStorage.setItem('lastSeenUpdates', lastSeenTimestamp.toString());
  
  const badge = document.getElementById('updatesBadge');
  if (badge) badge.style.display = 'none';
  
  notificationPending = false;
}

/**
 * Check for new updates and show badge
 */
export function checkForNewUpdates(data) {
  if (!data) return;
  
  const events = Object.values(data);
  const newEvents = events.filter(e => (e.timestamp || 0) > lastSeenTimestamp);
  
  if (newEvents.length > 0 && !notificationPending) {
    const badge = document.getElementById('updatesBadge');
    if (badge) {
      badge.textContent = newEvents.length > 99 ? '99+' : newEvents.length;
      badge.style.display = 'flex';
    }
    notificationPending = true;
  }
}

/**
 * Initialize live sync indicator
 */
export function initLiveSync(onManualSync) {
  const liveSync = document.getElementById('liveSyncContainer');
  const syncIcon = document.getElementById('syncIcon');
  const syncText = document.getElementById('syncText');
  const syncTimestamp = document.getElementById('syncTimestamp');
  
  if (!liveSync) return;
  
  // Update timestamp periodically
  setInterval(updateTimestamp, 30000);
  
  // Manual sync click
  liveSync.addEventListener('click', () => {
    startSyncAnimation();
    if (onManualSync) {
      onManualSync().then(() => {
        setTimeout(stopSyncAnimation, 500);
      }).catch(() => {
        stopSyncAnimation();
      });
    }
  });
  
  function updateTimestamp() {
    if (!lastSync) {
      if (syncTimestamp) syncTimestamp.textContent = '–';
      return;
    }
    
    const diffMs = Date.now() - lastSync;
    const diffMin = Math.floor(diffMs / 60000);
    
    if (syncTimestamp) {
      if (diffMin < 1) syncTimestamp.textContent = '(just now)';
      else if (diffMin === 1) syncTimestamp.textContent = '(1 min ago)';
      else syncTimestamp.textContent = `(${diffMin} min ago)`;
    }
  }
}

/**
 * Start sync animation
 */
export function startSyncAnimation() {
  const liveSync = document.getElementById('liveSyncContainer');
  const syncIcon = document.getElementById('syncIcon');
  const syncText = document.getElementById('syncText');
  
  if (liveSync) liveSync.classList.add('sync-active');
  if (syncIcon) syncIcon.classList.add('sync-spinning');
  if (syncText) syncText.textContent = 'Syncing…';
}

/**
 * Stop sync animation
 */
export function stopSyncAnimation() {
  const liveSync = document.getElementById('liveSyncContainer');
  const syncIcon = document.getElementById('syncIcon');
  const syncText = document.getElementById('syncText');
  const syncTimestamp = document.getElementById('syncTimestamp');
  
  if (liveSync) liveSync.classList.remove('sync-active');
  if (syncIcon) syncIcon.classList.remove('sync-spinning');
  if (syncText) syncText.textContent = 'Live Sync';
  
  lastSync = Date.now();
  
  if (syncTimestamp) syncTimestamp.textContent = '(just now)';
}

/**
 * Open paywall modal
 */
export function openPaywall() {
  const modal = document.getElementById('paywallOverlay');
  if (modal) modal.classList.add('active');
}

/**
 * Close paywall modal
 */
export function closePaywall() {
  const modal = document.getElementById('paywallOverlay');
  if (modal) modal.classList.remove('active');
}

/**
 * Open account modal
 */
export function openAccountModal() {
  const modal = document.getElementById('accountOverlay');
  if (modal) modal.classList.add('active');
}

/**
 * Close account modal
 */
export function closeAccountModal() {
  const modal = document.getElementById('accountOverlay');
  if (modal) modal.classList.remove('active');
}

/**
 * Show login form
 */
export function showLoginForm() {
  document.getElementById('loginView')?.style.setProperty('display', 'block');
  document.getElementById('signUpView')?.style.setProperty('display', 'none');
  document.getElementById('accountView')?.style.setProperty('display', 'none');
}

/**
 * Show sign up form
 */
export function showSignUpForm() {
  document.getElementById('loginView')?.style.setProperty('display', 'none');
  document.getElementById('signUpView')?.style.setProperty('display', 'block');
  document.getElementById('accountView')?.style.setProperty('display', 'none');
}

/**
 * Show account view (logged in)
 */
export function showAccountView(user, subscription) {
  document.getElementById('loginView')?.style.setProperty('display', 'none');
  document.getElementById('signUpView')?.style.setProperty('display', 'none');
  document.getElementById('accountView')?.style.setProperty('display', 'block');
  
  // Update user info
  const userName = document.getElementById('userName');
  const userEmail = document.getElementById('userEmail');
  const userAvatar = document.getElementById('userAvatar');
  
  if (userName) userName.textContent = user.displayName || 'User';
  if (userEmail) userEmail.textContent = user.email || '';
  if (userAvatar && user.photoURL) {
    userAvatar.style.backgroundImage = `url(${user.photoURL})`;
    userAvatar.textContent = '';
  }
  
  // Update subscription status
  const statusBadge = document.getElementById('statusBadge');
  const statusDesc = document.getElementById('statusDescription');
  const upgradeBtn = document.getElementById('upgradeBtn');
  const manageBtn = document.getElementById('manageBtn');
  
  if (subscription?.status === 'active' || subscription?.status === 'trialing') {
    if (statusBadge) {
      statusBadge.textContent = 'Premium';
      statusBadge.className = 'status-badge premium';
    }
    if (statusDesc) statusDesc.textContent = 'Full access to all markets';
    if (upgradeBtn) upgradeBtn.style.display = 'none';
    if (manageBtn) manageBtn.style.display = 'block';
  } else {
    if (statusBadge) {
      statusBadge.textContent = 'Free Plan';
      statusBadge.className = 'status-badge free';
    }
    if (statusDesc) statusDesc.textContent = '5 markets per region';
    if (upgradeBtn) upgradeBtn.style.display = 'block';
    if (manageBtn) manageBtn.style.display = 'none';
  }
}

/**
 * Close deep analysis modal
 */
export function closeDeepModal() {
  const modal = document.getElementById('deepModalOverlay');
  if (modal) modal.classList.remove('active');
}

/**
 * Close verification modal
 */
export function closeVerificationModal() {
  const modal = document.getElementById('verificationModal');
  if (modal) modal.classList.remove('active');
}

// Expose to window for onclick handlers
if (typeof window !== 'undefined') {
  window.openPaywall = openPaywall;
  window.closePaywall = closePaywall;
  window.openAccountModal = openAccountModal;
  window.closeAccountModal = closeAccountModal;
  window.showLoginForm = showLoginForm;
  window.showSignUpForm = showSignUpForm;
  window.closeDeepModal = closeDeepModal;
  window.closeVerificationModal = closeVerificationModal;
}
