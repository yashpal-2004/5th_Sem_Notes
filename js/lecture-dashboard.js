import { listenChecklistProgress, setChecklistProgress } from './firebase-service.js';

/**
 * Initializes checklist progress, archive/unarchive actions, and status filtering
 * for a subject's lecture dashboard page.
 */
export function initLectureDashboard({ archiveStorageKey }) {
    let checklistState = {};
    let currentStatusFilter = 'all';

    function getArchivedIds() {
        try {
            const raw = localStorage.getItem(archiveStorageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? new Set(parsed) : new Set();
        } catch {
            return new Set();
        }
    }

    function saveArchivedIds(archivedSet) {
        try {
            localStorage.setItem(archiveStorageKey, JSON.stringify([...archivedSet]));
        } catch {
            // Ignore storage quota or privacy mode errors
        }
    }

    function updateArchiveButton(btn, isArchived) {
        if (!btn) return;
        if (isArchived) {
            btn.className = 'card-action-btn unarchive-btn';
            btn.title = 'Unarchive lecture';
            btn.setAttribute('aria-label', 'Unarchive lecture');
            btn.innerHTML = `
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>
                <span>Unarchive</span>
            `;
        } else {
            btn.className = 'card-action-btn archive-btn';
            btn.title = 'Archive lecture';
            btn.setAttribute('aria-label', 'Archive lecture');
            btn.innerHTML = `
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>
            `;
        }
    }

    function applyFilter() {
        let visibleCount = 0;
        document.querySelectorAll('.lecture-card').forEach(card => {
            const isCompleted = card.classList.contains('completed');
            const isArchived = card.classList.contains('archived');
            let shouldShow = false;

            if (currentStatusFilter === 'archived') {
                shouldShow = isArchived;
            } else if (!isArchived) {
                if (currentStatusFilter === 'all') {
                    shouldShow = true;
                } else if (currentStatusFilter === 'completed') {
                    shouldShow = isCompleted;
                } else if (currentStatusFilter === 'pending') {
                    shouldShow = !isCompleted;
                }
            }

            card.style.display = shouldShow ? '' : 'none';
            if (shouldShow) visibleCount++;
        });

        // Hide phase dividers whose following lectures-grid has no visible cards
        document.querySelectorAll('.lectures-phase-divider').forEach(divider => {
            const grid = divider.nextElementSibling;
            if (grid && grid.classList.contains('lectures-grid')) {
                const hasVisible = Array.from(grid.querySelectorAll('.lecture-card')).some(c => c.style.display !== 'none');
                divider.style.display = hasVisible ? '' : 'none';
                grid.style.display = hasVisible ? '' : 'none';
            } else if (divider.dataset.phase === 'post') {
                divider.style.display = currentStatusFilter === 'archived' ? 'none' : '';
            }
        });

        const emptyEl = document.getElementById('lecturesEmptyState');
        const titleEl = document.getElementById('emptyStateTitle');
        const descEl = document.getElementById('emptyStateDesc');
        if (emptyEl && titleEl && descEl) {
            if (visibleCount === 0) {
                const messages = {
                    archived: {
                        title: 'No archived lectures',
                        desc: 'Lectures you archive from the main list will appear here so you can restore them anytime.'
                    },
                    completed: {
                        title: 'No completed lectures',
                        desc: 'Mark an active lecture as complete to see it in this view.'
                    },
                    pending: {
                        title: 'No pending lectures',
                        desc: 'All active lectures are marked as completed.'
                    },
                    all: {
                        title: 'All lectures are archived',
                        desc: 'Switch to the Archived tab to view or restore hidden lectures.'
                    }
                };
                const msg = messages[currentStatusFilter] || messages.all;
                titleEl.textContent = msg.title;
                descEl.textContent = msg.desc;
                emptyEl.classList.add('visible');
            } else {
                emptyEl.classList.remove('visible');
            }
        }
    }

    function updateProgress() {
        const cards = Array.from(document.querySelectorAll('.lecture-card'));
        const archivedCount = cards.filter(c => c.classList.contains('archived')).length;
        const activeCards = cards.filter(c => !c.classList.contains('archived'));
        const totalActive = activeCards.length;
        const completedActive = activeCards.filter(c => c.classList.contains('completed')).length;
        const remainingActive = totalActive - completedActive;

        const cAll = document.getElementById('countAll');
        const cComp = document.getElementById('countCompleted');
        const cPend = document.getElementById('countPending');
        const cArch = document.getElementById('countArchived');
        if (cAll) cAll.innerText = totalActive;
        if (cComp) cComp.innerText = completedActive;
        if (cPend) cPend.innerText = remainingActive;
        if (cArch) cArch.innerText = archivedCount;

        applyFilter();

        const navStats = document.querySelector('.nav-stats');
        if (navStats) {
            const remainingText = remainingActive === 0
                ? `<span style="color:#059669;font-weight:700;">Completed</span>`
                : `<span style="color:#d97706;font-weight:700;">${remainingActive} Left</span>`;
            navStats.innerHTML = `${totalActive} Lectures &bull; ${completedActive} Done &bull; ${remainingText}`;
        }
    }

    function renderUI() {
        const archivedIds = getArchivedIds();
        document.querySelectorAll('.lecture-card').forEach(card => {
            const id = card.getAttribute('data-lecture-id');
            const isCompleted = checklistState[id] === true || localStorage.getItem('nst-completed-' + id) === 'true';
            const isArchived = archivedIds.has(id);

            card.classList.toggle('completed', isCompleted);
            card.classList.toggle('archived', isArchived);
            updateArchiveButton(card.querySelector('.archive-btn, .unarchive-btn'), isArchived);
        });
        updateProgress();
    }

    async function toggleComplete(event, id) {
        event.preventDefault();
        event.stopPropagation();
        const card = document.querySelector(`.lecture-card[data-lecture-id="${id}"]`);
        if (!card) return;
        const isCompleted = !card.classList.contains('completed');

        localStorage.setItem('nst-completed-' + id, isCompleted);
        card.classList.toggle('completed', isCompleted);
        updateProgress();

        await setChecklistProgress(id, isCompleted);
    }

    function toggleArchive(event, id) {
        event.preventDefault();
        event.stopPropagation();
        const archivedIds = getArchivedIds();
        const willArchive = !archivedIds.has(id);

        if (willArchive) {
            archivedIds.add(id);
        } else {
            archivedIds.delete(id);
        }
        saveArchivedIds(archivedIds);

        const card = document.querySelector(`.lecture-card[data-lecture-id="${id}"]`);
        if (card) {
            card.classList.toggle('archived', willArchive);
            updateArchiveButton(card.querySelector('.archive-btn, .unarchive-btn'), willArchive);
        }
        updateProgress();
    }

    function filterLectures(status) {
        currentStatusFilter = status;
        document.querySelectorAll('#statusFilterBar .status-pill').forEach(btn => {
            const isMatch = btn.getAttribute('onclick').includes(`'${status}'`);
            btn.classList.toggle('active', isMatch);
        });
        applyFilter();
    }

    window.toggleComplete = toggleComplete;
    window.toggleArchive = toggleArchive;
    window.filterLectures = filterLectures;

    document.addEventListener('DOMContentLoaded', () => {
        const archivedIds = getArchivedIds();
        document.querySelectorAll('.lecture-card').forEach(card => {
            const id = card.getAttribute('data-lecture-id');
            const actions = card.querySelector('.lecture-card-actions');
            if (!id || !actions || actions.querySelector('.archive-btn, .unarchive-btn')) return;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.onclick = (event) => toggleArchive(event, id);
            updateArchiveButton(btn, archivedIds.has(id));

            const checkbox = actions.querySelector('.lecture-checkbox');
            actions.insertBefore(btn, checkbox || null);
        });

        renderUI();

        listenChecklistProgress((data) => {
            checklistState = data;
            renderUI();
        });
    });
}
