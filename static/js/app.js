// Global state variables
let releaseData = null;
let selectedUpdate = null;
let currentFilters = {
  type: 'all',
  search: ''
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshSpinner = document.getElementById('refresh-spinner');
const lastFetchedTime = document.getElementById('last-fetched-time');
const feedLoading = document.getElementById('feed-loading');
const feedEmpty = document.getElementById('feed-empty');
const releaseFeed = document.getElementById('release-feed');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const resetFiltersBtn = document.getElementById('reset-filters-btn');
const filterPills = document.querySelectorAll('.pill');
const toast = document.getElementById('toast');

// Stats elements
const statAll = document.querySelector('#stat-all .stat-count');
const statFeatures = document.querySelector('#stat-features .stat-count');
const statIssues = document.querySelector('#stat-issues .stat-count');
const statDeprecations = document.querySelector('#stat-deprecations .stat-count');

// Desktop Composer elements
const composerEmpty = document.getElementById('composer-empty');
const composerActive = document.getElementById('composer-active');
const compDate = document.getElementById('comp-date');
const compBadge = document.getElementById('comp-badge');
const compSnippet = document.getElementById('comp-snippet');
const tweetTextarea = document.getElementById('tweet-text');
const charCounter = document.getElementById('char-counter');
const charWarning = document.getElementById('char-warning');
const copyTweetBtn = document.getElementById('copy-tweet-btn');
const tweetIntentBtn = document.getElementById('tweet-intent-btn');
const originalLink = document.getElementById('original-link');

// Mobile Composer elements (Dialog)
const mobileComposerDialog = document.getElementById('mobile-composer-dialog');
const closeDialogBtn = document.getElementById('close-dialog-btn');
const dialogCompDate = document.getElementById('dialog-comp-date');
const dialogCompBadge = document.getElementById('dialog-comp-badge');
const dialogCompSnippet = document.getElementById('dialog-comp-snippet');
const dialogTweetTextarea = document.getElementById('dialog-tweet-text');
const dialogCharCounter = document.getElementById('dialog-char-counter');
const dialogCharWarning = document.getElementById('dialog-char-warning');
const dialogCopyBtn = document.getElementById('dialog-copy-btn');
const dialogTweetBtn = document.getElementById('dialog-tweet-btn');

/* --- Fetch and Initialize --- */
async function fetchReleases(forceRefresh = false) {
  setLoadingState(true);
  try {
    const url = `/api/releases?force_refresh=${forceRefresh}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}`);
    }
    
    releaseData = await response.json();
    
    // Update fetch timestamp and stats
    lastFetchedTime.textContent = `Synced: ${releaseData.fetched_at.split(' ')[1]}`;
    updateStats(releaseData.stats);
    
    // Render the release notes timeline
    renderTimeline();
  } catch (error) {
    console.error('Error fetching release notes:', error);
    showToast(`Error syncing feed: ${error.message}`);
    
    // Show empty state if we have no data
    if (!releaseData) {
      feedLoading.hidden = true;
      feedEmpty.hidden = false;
    }
  } finally {
    setLoadingState(false);
  }
}

function setLoadingState(isLoading) {
  if (isLoading) {
    feedLoading.style.display = 'flex';
    feedLoading.hidden = false;
    releaseFeed.style.opacity = '0.5';
    refreshBtn.disabled = true;
    refreshSpinner.classList.add('spinning');
  } else {
    feedLoading.style.display = 'none';
    feedLoading.hidden = true;
    releaseFeed.style.opacity = '1';
    refreshBtn.disabled = false;
    refreshSpinner.classList.remove('spinning');
  }
}

function updateStats(stats) {
  statAll.textContent = stats.total_updates || 0;
  statFeatures.textContent = stats.Feature || 0;
  statIssues.textContent = stats.Issue || 0;
  statDeprecations.textContent = (stats.Deprecation || 0) + (stats.Change || 0);
}

/* --- Render Feed --- */
function renderTimeline() {
  releaseFeed.innerHTML = '';
  
  if (!releaseData || !releaseData.entries || releaseData.entries.length === 0) {
    feedEmpty.hidden = false;
    return;
  }
  
  let visibleEntriesCount = 0;
  
  releaseData.entries.forEach((entry, entryIndex) => {
    // Filter updates in this entry
    const filteredUpdates = entry.updates.filter(update => {
      // 1. Filter by category pill
      const matchesType = currentFilters.type === 'all' || update.type === currentFilters.type;
      
      // 2. Filter by search input (matches title, type, content plaintext)
      let matchesSearch = true;
      if (currentFilters.search) {
        const query = currentFilters.search.toLowerCase();
        
        // Strip HTML tags for clean searching
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = update.content;
        const textContent = (tempDiv.textContent || tempDiv.innerText || '').toLowerCase();
        
        matchesSearch = (
          entry.date.toLowerCase().includes(query) ||
          update.type.toLowerCase().includes(query) ||
          textContent.includes(query)
        );
      }
      
      return matchesType && matchesSearch;
    });
    
    // If this date entry has updates after filtering, render it
    if (filteredUpdates.length > 0) {
      visibleEntriesCount++;
      
      const dateCard = document.createElement('div');
      dateCard.className = 'date-group-card fade-in';
      dateCard.style.animationDelay = `${visibleEntriesCount * 0.05}s`;
      
      // Date Group Header
      const header = document.createElement('div');
      header.className = 'date-header';
      header.innerHTML = `
        <svg class="date-icon" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
        </svg>
        <span>${entry.date}</span>
      `;
      dateCard.appendChild(header);
      
      // Updates List
      const list = document.createElement('div');
      list.className = 'date-updates-list';
      
      filteredUpdates.forEach(update => {
        const updateCard = document.createElement('article');
        updateCard.className = `update-card ${update.type}`;
        updateCard.setAttribute('id', `card-${update.id}`);
        
        // Set selected class if selected
        if (selectedUpdate && selectedUpdate.id === update.id) {
          updateCard.classList.add('selected');
        }
        
        // Structure content
        updateCard.innerHTML = `
          <div class="update-card-header">
            <span class="badge ${update.type}">${update.type}</span>
          </div>
          <div class="update-card-content">
            ${update.content}
          </div>
          <div class="update-card-footer">
            <span class="select-hint">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
              ${(selectedUpdate && selectedUpdate.id === update.id) ? 'Selected for Share' : 'Select to Tweet'}
            </span>
          </div>
        `;
        
        // Card click handler
        updateCard.addEventListener('click', (e) => {
          // Prevent selecting if clicking an actual link in the release note
          if (e.target.tagName === 'A') return;
          
          selectReleaseItem(update, entry);
        });
        
        list.appendChild(updateCard);
      });
      
      dateCard.appendChild(list);
      releaseFeed.appendChild(dateCard);
    }
  });
  
  feedEmpty.hidden = visibleEntriesCount > 0;
}

/* --- Selection and Composition --- */
function selectReleaseItem(update, entry) {
  // Highlight active card
  document.querySelectorAll('.update-card').forEach(card => {
    card.classList.remove('selected');
    const hint = card.querySelector('.select-hint');
    if (hint) {
      hint.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
        Select to Tweet
      `;
    }
  });
  
  selectedUpdate = update;
  const activeCard = document.getElementById(`card-${update.id}`);
  if (activeCard) {
    activeCard.classList.add('selected');
    const hint = activeCard.querySelector('.select-hint');
    if (hint) {
      hint.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
        Selected for Share
      `;
    }
  }

  // Generate Tweet text
  const composedText = generateTweetText(update, entry);
  
  // Choose composer layout based on device viewport width
  if (window.innerWidth > 992) {
    // Desktop: Update Right Sticky Panel
    composerEmpty.hidden = true;
    composerActive.hidden = false;
    
    compDate.textContent = entry.date;
    compBadge.className = `badge ${update.type}`;
    compBadge.textContent = update.type;
    
    // Create text snippet
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = update.content;
    compSnippet.textContent = tempDiv.textContent || tempDiv.innerText || "";
    
    tweetTextarea.value = composedText;
    originalLink.href = entry.link || 'https://cloud.google.com/bigquery/docs/release-notes';
    
    // Update counter
    updateCharCount(tweetTextarea.value, charCounter, charWarning);
    
    // Scroll composer into view if needed
    document.getElementById('composer-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else {
    // Mobile/Tablet: Show Modal Dialog
    dialogCompDate.textContent = entry.date;
    dialogCompBadge.className = `badge ${update.type}`;
    dialogCompBadge.textContent = update.type;
    
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = update.content;
    dialogCompSnippet.textContent = tempDiv.textContent || tempDiv.innerText || "";
    
    dialogTweetTextarea.value = composedText;
    
    // Update dialog counter
    updateCharCount(dialogTweetTextarea.value, dialogCharCounter, dialogCharWarning);
    
    // Open Dialog
    mobileComposerDialog.showModal();
  }
}

function generateTweetText(update, entry) {
  // Strip HTML to get clean text
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = update.content;
  let text = tempDiv.textContent || tempDiv.innerText || "";
  
  // Clean whitespace
  text = text.replace(/\s+/g, ' ').trim();
  
  // Truncate clean text for snippet
  const limit = 140;
  let textSnippet = text;
  if (text.length > limit) {
    textSnippet = text.substring(0, limit - 3) + "...";
  }
  
  // Format emoji based on type
  let emoji = "📢";
  if (update.type === "Feature") emoji = "🚀";
  else if (update.type === "Issue") emoji = "⚠️";
  else if (update.type === "Deprecation") emoji = "🛑";
  else if (update.type === "Change") emoji = "🔄";
  
  const link = entry.link || 'https://cloud.google.com/bigquery/docs/release-notes';
  
  return `${emoji} Google Cloud #BigQuery Release (${entry.date})

[${update.type.toUpperCase()}] ${textSnippet}

See details: ${link}
#GoogleCloud #DataEngineering`;
}

function updateCharCount(text, counterElement, warningElement) {
  const length = text.length;
  counterElement.textContent = `${length} / 280`;
  
  if (length > 280) {
    counterElement.classList.add('danger');
    warningElement.hidden = false;
  } else {
    counterElement.classList.remove('danger');
    warningElement.hidden = true;
  }
  
  // Update tweet intent URLs dynamically
  const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  tweetIntentBtn.href = intentUrl;
  dialogTweetBtn.href = intentUrl;
}

/* --- Clipboard Copy Utilities --- */
function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast("Tweet copied to clipboard!");
  }).catch(err => {
    console.error('Failed to copy text: ', err);
    showToast("Failed to copy text.");
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => {
      toast.hidden = true;
    }, 300);
  }, 2500);
}

/* --- Filters & Search logic --- */
function applyFilters() {
  currentFilters.search = searchInput.value.trim();
  
  // Show / Hide clear search button
  clearSearchBtn.hidden = currentFilters.search.length === 0;
  
  renderTimeline();
}

function resetFilters() {
  searchInput.value = '';
  clearSearchBtn.hidden = true;
  currentFilters.search = '';
  currentFilters.type = 'all';
  
  filterPills.forEach(pill => {
    if (pill.dataset.filter === 'all') {
      pill.classList.add('active');
    } else {
      pill.classList.remove('active');
    }
  });
  
  renderTimeline();
}

/* --- Event Listeners Setup --- */
function setupEventListeners() {
  // Refresh feed button
  refreshBtn.addEventListener('click', () => {
    fetchReleases(true);
  });
  
  // Search bar
  searchInput.addEventListener('input', applyFilters);
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    applyFilters();
  });
  
  // Reset filters in empty feed state
  resetFiltersBtn.addEventListener('click', resetFilters);
  
  // Filter pills
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilters.type = pill.dataset.filter;
      renderTimeline();
    });
  });
  
  // Desktop composer listeners
  tweetTextarea.addEventListener('input', (e) => {
    updateCharCount(e.target.value, charCounter, charWarning);
  });
  
  copyTweetBtn.addEventListener('click', () => {
    copyToClipboard(tweetTextarea.value);
  });
  
  // Mobile composer dialog listeners
  dialogTweetTextarea.addEventListener('input', (e) => {
    updateCharCount(e.target.value, dialogCharCounter, dialogCharWarning);
  });
  
  dialogCopyBtn.addEventListener('click', () => {
    copyToClipboard(dialogTweetTextarea.value);
  });
  
  closeDialogBtn.addEventListener('click', () => {
    mobileComposerDialog.close();
  });

  // Native <dialog> backdrop click fallback (Web Guidance specs)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    mobileComposerDialog.addEventListener('click', (event) => {
      if (event.target !== mobileComposerDialog) return;
      
      const rect = mobileComposerDialog.getBoundingClientRect();
      const isDialogContent = (
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      );
      
      if (!isDialogContent) {
        mobileComposerDialog.close();
      }
    });
  }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  fetchReleases(false);
});
