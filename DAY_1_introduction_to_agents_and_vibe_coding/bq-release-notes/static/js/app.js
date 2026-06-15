// Application State
const state = {
    notes: [],         // Array of date groups: { date, updated, link, updates: [{ id, type, content }] }
    selectedItems: {}, // Map of item_id -> { date, type, content, link }
    filters: {
        search: '',
        type: 'all',
        sort: 'newest'
    },
    lastUpdated: ''
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const statusTime = document.getElementById('status-time');
const feedContainer = document.getElementById('feed-container');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const themeIcon = document.getElementById('theme-icon');
const exportCsvBtn = document.getElementById('export-csv-btn');

// Stats Elements
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statChanges = document.getElementById('stat-changes');
const statAnnouncements = document.getElementById('stat-announcements');

// Filtering Elements
const searchInput = document.getElementById('search-input');
const filterPills = document.getElementById('filter-pills');
const sortSelect = document.getElementById('sort-select');

// Composer Elements
const composerEmpty = document.getElementById('composer-empty');
const composerWorkspace = document.getElementById('composer-workspace');
const selectedItemsList = document.getElementById('selected-items-list');
const tweetText = document.getElementById('tweet-text');
const charCounter = document.getElementById('char-counter');
const clearComposer = document.getElementById('clear-composer');
const addHashtagsBtn = document.getElementById('add-hashtags');
const addDateHeaderBtn = document.getElementById('add-date-header');
const tweetBtn = document.getElementById('tweet-btn');
const toastContainer = document.getElementById('toast-container');

// Init
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    fetchNotes(false);
    setupEventListeners();
});

// Event Listeners Setup
function setupEventListeners() {
    refreshBtn.addEventListener('click', () => fetchNotes(true));
    
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const currentTheme = document.body.getAttribute('data-theme') || 'dark';
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            document.body.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);
            updateThemeIcon(newTheme);
            showToast(`Switched to ${newTheme} theme.`);
        });
    }

    if (exportCsvBtn) {
        exportCsvBtn.addEventListener('click', exportToCSV);
    }
    
    searchInput.addEventListener('input', (e) => {
        state.filters.search = e.target.value.toLowerCase();
        renderFeed();
    });

    filterPills.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;
        
        // Remove active class from all pills
        filterPills.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        
        state.filters.type = pill.dataset.type;
        renderFeed();
    });

    sortSelect.addEventListener('change', (e) => {
        state.filters.sort = e.target.value;
        renderFeed();
    });

    tweetText.addEventListener('input', updateCharCount);
    
    clearComposer.addEventListener('click', (e) => {
        e.preventDefault();
        state.selectedItems = {};
        updateComposerUI();
        renderFeed(); // Re-render to clear visual card highlights
        showToast('Selection cleared.');
    });

    addHashtagsBtn.addEventListener('click', () => {
        const hashtags = ' #BigQuery #GoogleCloud #GCP';
        if (!tweetText.value.includes(hashtags.trim())) {
            tweetText.value = tweetText.value.trim() + hashtags;
            updateCharCount();
            showToast('Hashtags appended.');
        }
    });

    addDateHeaderBtn.addEventListener('click', () => {
        const prefix = 'BigQuery Updates:\n';
        if (!tweetText.value.startsWith(prefix)) {
            tweetText.value = prefix + tweetText.value;
            updateCharCount();
            showToast('Header prefix added.');
        }
    });

    tweetBtn.addEventListener('click', () => {
        const text = tweetText.value.trim();
        if (!text) {
            showToast('Tweet draft cannot be empty.', 'error');
            return;
        }
        
        const count = getTwitterCharCount(text);
        if (count > 280) {
            showToast('Tweet exceeds X length limit (280 characters).', 'error');
            return;
        }

        // Open X Intent
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
        showToast('X Intent opened in a new tab.');
    });
}

// Fetch Notes API
async function fetchNotes(forceRefresh = false) {
    toggleLoading(true);
    
    try {
        const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const res = await response.json();
        
        if (res.status === 'error') {
            throw new Error(res.message);
        }
        
        state.notes = res.data;
        state.lastUpdated = res.last_updated;
        
        // Populate stats & render
        updateStats();
        renderFeed();
        
        statusTime.textContent = `Last synced: ${state.lastUpdated} ${res.cached ? '(Cached)' : ''}`;
        
        if (forceRefresh) {
            showToast('Successfully refreshed latest release notes!');
        }
    } catch (error) {
        console.error('Fetch error:', error);
        showToast(`Error: ${error.message}`, 'error');
        statusTime.textContent = 'Failed to sync latest feed';
    } finally {
        toggleLoading(false);
    }
}

// Toggle Loading Skeletons
function toggleLoading(isLoading) {
    if (isLoading) {
        refreshIcon.classList.add('animate-spin');
        refreshBtn.disabled = true;
        
        // Show skeletons, hide main content if it is first load
        feedContainer.innerHTML = `
            <div class="daily-section skeleton-wrapper">
                <div class="daily-header">
                    <div class="skeleton-text skeleton" style="width: 150px; height: 1.5rem;"></div>
                    <div class="daily-line"></div>
                </div>
                <div class="update-card skeleton" style="height: 120px; border-radius: 16px;"></div>
                <div class="update-card skeleton" style="height: 100px; border-radius: 16px;"></div>
            </div>
            <div class="daily-section skeleton-wrapper">
                <div class="daily-header">
                    <div class="skeleton-text skeleton" style="width: 120px; height: 1.5rem;"></div>
                    <div class="daily-line"></div>
                </div>
                <div class="update-card skeleton" style="height: 110px; border-radius: 16px;"></div>
            </div>
        `;
    } else {
        refreshIcon.classList.remove('animate-spin');
        refreshBtn.disabled = false;
    }
}

// Compute Statistics
function updateStats() {
    let total = 0;
    let features = 0;
    let changes = 0;
    let announcements = 0;

    state.notes.forEach(day => {
        day.updates.forEach(update => {
            total++;
            const type = update.type.toLowerCase();
            if (type === 'feature') features++;
            else if (type === 'change') changes++;
            else if (type === 'announcement') announcements++;
        });
    });

    // Animate stats counter
    animateCount(statTotal, total);
    animateCount(statFeatures, features);
    animateCount(statChanges, changes);
    animateCount(statAnnouncements, announcements);
}

function animateCount(element, target) {
    let current = 0;
    const duration = 800; // ms
    const stepTime = Math.max(Math.floor(duration / target), 15);
    
    // Clear previous intervals if any
    if (element.timer) clearInterval(element.timer);
    
    element.timer = setInterval(() => {
        current += Math.ceil((target - current) / 6);
        if (current >= target) {
            element.textContent = target;
            clearInterval(element.timer);
        } else {
            element.textContent = current;
        }
    }, stepTime);
}

// Render Feed
function renderFeed() {
    // 1. Filter and sort notes
    let processedNotes = JSON.parse(JSON.stringify(state.notes)); // Deep copy to prevent mutating state
    
    // Filter updates inside each day
    processedNotes.forEach(day => {
        day.updates = day.updates.filter(update => {
            // Filter by type
            if (state.filters.type !== 'all' && update.type.toLowerCase() !== state.filters.type) {
                return false;
            }
            // Filter by search text
            if (state.filters.search) {
                const plainText = stripHtml(update.content).toLowerCase();
                const typeText = update.type.toLowerCase();
                if (!plainText.includes(state.filters.search) && !typeText.includes(state.filters.search)) {
                    return false;
                }
            }
            return true;
        });
    });

    // Remove days that have no updates left after filtering
    processedNotes = processedNotes.filter(day => day.updates.length > 0);

    // Sort days
    processedNotes.sort((a, b) => {
        const dateA = new Date(a.updated);
        const dateB = new Date(b.updated);
        return state.filters.sort === 'newest' ? dateB - dateA : dateA - dateB;
    });

    // 2. Build DOM
    if (processedNotes.length === 0) {
        feedContainer.innerHTML = `
            <div style="text-align: center; padding: 4rem; color: var(--text-muted);">
                <i class="fa-solid fa-folder-open" style="font-size: 3rem; margin-bottom: 1rem; color: var(--border-color);"></i>
                <p style="font-size: 1.1rem; font-weight: 500;">No release notes match your criteria.</p>
                <p style="font-size: 0.9rem; margin-top: 0.25rem;">Try modifying your search or filter settings.</p>
            </div>
        `;
        return;
    }

    feedContainer.innerHTML = '';

    processedNotes.forEach(day => {
        const dailySection = document.createElement('section');
        dailySection.className = 'daily-section';

        const dailyHeader = document.createElement('div');
        dailyHeader.className = 'daily-header';
        
        const dateSpan = document.createElement('span');
        dateSpan.className = 'daily-date';
        dateSpan.textContent = day.date;
        
        const lineDiv = document.createElement('div');
        lineDiv.className = 'daily-line';

        dailyHeader.appendChild(dateSpan);
        dailyHeader.appendChild(lineDiv);
        dailySection.appendChild(dailyHeader);

        day.updates.forEach(update => {
            const isSelected = !!state.selectedItems[update.id];
            
            const card = document.createElement('div');
            card.className = `update-card ${isSelected ? 'selected' : ''}`;
            card.dataset.id = update.id;
            
            // Allow card click selection
            card.addEventListener('click', (e) => {
                // If they clicked on an anchor link inside, don't toggle card selection
                if (e.target.tagName === 'A' || e.target.closest('a')) {
                    return;
                }
                toggleCardSelection(update, day);
            });

            const checkboxContainer = document.createElement('div');
            checkboxContainer.className = 'select-toggle-container';
            checkboxContainer.innerHTML = `
                <div class="custom-checkbox">
                    <i class="fa-solid fa-check"></i>
                </div>
            `;

            const bodyDiv = document.createElement('div');
            bodyDiv.className = 'update-body';

            const metaRow = document.createElement('div');
            metaRow.className = 'update-meta-row';

            const typeBadge = document.createElement('span');
            const typeClass = update.type.toLowerCase();
            typeBadge.className = `badge badge-${typeClass === 'feature' || typeClass === 'change' || typeClass === 'announcement' || typeClass === 'deprecation' ? typeClass : 'general'}`;
            typeBadge.textContent = update.type;

            const quickActions = document.createElement('div');
            quickActions.className = 'quick-actions';
            
            const copyQuickBtn = document.createElement('button');
            copyQuickBtn.className = 'btn btn-secondary btn-icon-only';
            copyQuickBtn.title = 'Copy update text to clipboard';
            copyQuickBtn.innerHTML = '<i class="fa-regular fa-copy"></i>';
            copyQuickBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const plainText = stripHtml(update.content).replace(/\s+/g, ' ').trim();
                const formattedText = `BigQuery ${update.type} (${day.date}):\n${plainText}`;
                navigator.clipboard.writeText(formattedText)
                    .then(() => showToast('Update copied to clipboard!'))
                    .catch(err => showToast('Failed to copy: ' + err, 'error'));
            });

            const tweetQuickBtn = document.createElement('button');
            tweetQuickBtn.className = 'btn btn-secondary btn-icon-only';
            tweetQuickBtn.title = 'Instantly Tweet this update';
            tweetQuickBtn.innerHTML = '<i class="fa-brands fa-x-twitter"></i>';
            tweetQuickBtn.addEventListener('click', (e) => {
                e.stopPropagation(); // Stop card click triggering
                
                // Clear other selections and select just this one to compose tweet
                state.selectedItems = {};
                toggleCardSelection(update, day, true);
                
                // Scroll to composer on mobile
                if (window.innerWidth <= 1024) {
                    composerWorkspace.scrollIntoView({ behavior: 'smooth' });
                }
            });

            quickActions.appendChild(copyQuickBtn);
            quickActions.appendChild(tweetQuickBtn);
            metaRow.appendChild(typeBadge);
            metaRow.appendChild(quickActions);

            const contentDiv = document.createElement('div');
            contentDiv.className = 'update-content';
            contentDiv.innerHTML = update.content;

            bodyDiv.appendChild(metaRow);
            bodyDiv.appendChild(contentDiv);
            
            card.appendChild(checkboxContainer);
            card.appendChild(bodyDiv);
            dailySection.appendChild(card);
        });

        feedContainer.appendChild(dailySection);
    });
}

// Toggle Selection
function toggleCardSelection(update, day, forceState = null) {
    const isSelected = forceState !== null ? forceState : !state.selectedItems[update.id];
    
    if (isSelected) {
        state.selectedItems[update.id] = {
            id: update.id,
            date: day.date,
            type: update.type,
            content: update.content,
            link: day.link
        };
    } else {
        delete state.selectedItems[update.id];
    }

    // Toggle card class directly for speed
    const cards = feedContainer.querySelectorAll(`[data-id="${update.id}"]`);
    cards.forEach(card => {
        if (isSelected) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });

    updateComposerUI();
}

// Update Composer UI based on selections
function updateComposerUI() {
    const selectedKeys = Object.keys(state.selectedItems);
    
    if (selectedKeys.length === 0) {
        composerEmpty.style.display = 'flex';
        composerWorkspace.style.display = 'none';
        return;
    }

    composerEmpty.style.display = 'none';
    composerWorkspace.style.display = 'flex';

    // Populate Pill List
    selectedItemsList.innerHTML = '';
    
    // Sort selected items by date descending (same order as feed)
    const sortedSelections = Object.values(state.selectedItems).sort((a, b) => {
        const idA = parseInt(a.id.split('-')[1]);
        const idB = parseInt(b.id.split('-')[1]);
        return idA - idB; // Order of entry in feed
    });

    sortedSelections.forEach(item => {
        const pill = document.createElement('div');
        pill.className = 'selected-item-pill';
        
        const plainText = stripHtml(item.content).replace(/\s+/g, ' ').trim();
        const typeClass = item.type.toLowerCase();
        
        pill.innerHTML = `
            <div class="selected-item-info">
                <div class="item-meta">
                    <span class="badge badge-${typeClass === 'feature' || typeClass === 'change' || typeClass === 'announcement' || typeClass === 'deprecation' ? typeClass : 'general'}" style="padding: 0.1rem 0.4rem; font-size: 0.65rem;">
                        ${item.type}
                    </span>
                    <span class="item-date">${item.date}</span>
                </div>
                <div class="item-preview">${plainText}</div>
            </div>
            <button class="btn-icon-only remove-item-btn" style="padding: 0.2rem;" title="Deselect item">
                <i class="fa-solid fa-xmark"></i>
            </button>
        `;

        // Remove listener
        pill.querySelector('.remove-item-btn').addEventListener('click', () => {
            const cards = feedContainer.querySelectorAll(`[data-id="${item.id}"]`);
            cards.forEach(c => c.classList.remove('selected'));
            delete state.selectedItems[item.id];
            updateComposerUI();
        });

        selectedItemsList.appendChild(pill);
    });

    // Populate Draft text
    tweetText.value = generateTweetDraft();
    updateCharCount();
}

// Generate Tweet Draft
function generateTweetDraft() {
    const selections = Object.values(state.selectedItems).sort((a, b) => {
        const idA = parseInt(a.id.split('-')[1]);
        const idB = parseInt(b.id.split('-')[1]);
        return idA - idB;
    });

    if (selections.length === 0) return '';

    if (selections.length === 1) {
        const item = selections[0];
        const plainText = stripHtml(item.content)
            .replace(/\s+/g, ' ')
            .replace(/&nbsp;/g, ' ')
            .trim();
        
        // Single update template
        let draft = `BigQuery ${item.type} (${item.date}):\n\n${plainText}`;
        
        // Add URL if present
        if (item.link) {
            draft += `\n\nRelease notes: ${item.link}`;
        }
        return draft;
    } else {
        // Multi-update template
        let draft = `BigQuery Release Updates:\n`;
        
        selections.forEach(item => {
            const plainText = stripHtml(item.content)
                .replace(/\s+/g, ' ')
                .replace(/&nbsp;/g, ' ')
                .trim();
            // Truncate individual items to fit
            const preview = plainText.length > 90 ? plainText.substring(0, 87) + '...' : plainText;
            draft += `\n• [${item.date}] (${item.type}): ${preview}`;
        });
        
        return draft;
    }
}

// Update Character count with warnings
function updateCharCount() {
    const text = tweetText.value;
    const count = getTwitterCharCount(text);
    
    charCounter.textContent = `${count} / 280`;
    
    charCounter.className = 'char-counter';
    if (count > 250 && count <= 280) {
        charCounter.classList.add('warning');
    } else if (count > 280) {
        charCounter.classList.add('error');
    }
}

// Helper: Twitter-aware character count (handles link sizing to 23 chars)
function getTwitterCharCount(text) {
    if (!text) return 0;
    
    // URL matching regex
    const urlRegex = /https?:\/\/[^\s$.?#].[^\s]*/g;
    
    // Replace all URLs with a 23-character string since X shortens all URLs to t.co (23 chars)
    let tempText = text.replace(urlRegex, '12345678901234567890123');
    
    return tempText.length;
}

// HTML stripper helper
function stripHtml(html) {
    const temp = document.createElement('div');
    temp.innerHTML = html;
    return temp.textContent || temp.innerText || '';
}

// Toast alerts helper
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    const iconClass = type === 'success' 
        ? 'fa-solid fa-circle-check' 
        : 'fa-solid fa-circle-exclamation';
        
    toast.innerHTML = `
        <i class="${iconClass}"></i>
        <span>${message}</span>
    `;
    
    toastContainer.appendChild(toast);
    
    // Auto slide out and remove
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s forwards reverse cubic-bezier(0.4, 0, 0.2, 1)';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4000);
}

// Theme Helpers
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.body.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);
}

function updateThemeIcon(theme) {
    if (themeIcon) {
        if (theme === 'light') {
            themeIcon.className = 'fa-solid fa-sun';
        } else {
            themeIcon.className = 'fa-solid fa-moon';
        }
    }
}

// CSV Export Helpers
function getFilteredNotesList() {
    let list = [];
    state.notes.forEach(day => {
        day.updates.forEach(update => {
            // Filter by type
            if (state.filters.type !== 'all' && update.type.toLowerCase() !== state.filters.type) {
                return;
            }
            // Filter by search text
            if (state.filters.search) {
                const plainText = stripHtml(update.content).toLowerCase();
                const typeText = update.type.toLowerCase();
                if (!plainText.includes(state.filters.search) && !typeText.includes(state.filters.search)) {
                    return;
                }
            }
            list.push({
                date: day.date,
                type: update.type,
                content: stripHtml(update.content).replace(/\s+/g, ' ').trim(),
                link: day.link
            });
        });
    });
    return list;
}

function exportToCSV() {
    const selectedKeys = Object.keys(state.selectedItems);
    const items = selectedKeys.length > 0
        ? Object.values(state.selectedItems).map(item => ({
            date: item.date,
            type: item.type,
            content: stripHtml(item.content).replace(/\s+/g, ' ').trim(),
            link: item.link
        }))
        : getFilteredNotesList();

    if (items.length === 0) {
        showToast('No notes available to export.', 'error');
        return;
    }

    let csvContent = "\ufeffDate,Type,Description,Link\n"; // Include UTF-8 BOM for Excel compatibility
    items.forEach(item => {
        const escapedContent = item.content.replace(/"/g, '""');
        csvContent += `"${item.date}","${item.type}","${escapedContent}","${item.link}"\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `bigquery_release_notes_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Exported ${items.length} updates to CSV!`);
}
