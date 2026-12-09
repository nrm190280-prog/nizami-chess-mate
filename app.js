/* ==========================================
   ГОЛОВНИЙ ФАЙЛ (app.js)
   ========================================== */

window.onload = function() {
    if (typeof Chess === 'undefined' || typeof Chessboard === 'undefined') {
        alert("Критична помилка: Бібліотеки Chess.js або Chessboard.js не завантажені.");
        return;
    }
    loadTasksFromStorage(); initEditor(); initTrainer(); initCropSelection();
    if (typeof applySavedThemes === 'function') applySavedThemes();
    if (taskOrderMode) setTaskOrder(taskOrderMode);
    updatePlayerInputs(); 
    initCategoryDropdown();
    initTrainerCategoryDropdown();
    injectCustomStyles();
    createPromotionModal();
    initStockfish();

    document.getElementById('prevBtn').onclick = function() { 
        if (!isBlitzMode && currentTaskIndex > 0) { currentTaskIndex--; loadCurrentTask(); }
    };
    document.getElementById('nextBtn').onclick = function() { 
        const tList = getTrainerTasks();
        if (!isBlitzMode && tList.length > 1) { 
            if (taskOrderMode === 'random') {
                let r; do { r = Math.floor(Math.random() * tList.length); } while(r === currentTaskIndex && tList.length > 1);
                currentTaskIndex = r;
            } else {
                currentTaskIndex++; if (currentTaskIndex >= tList.length) currentTaskIndex = 0;
            }
            loadCurrentTask(); 
        }
    };

    const solInput = document.getElementById('solutionMove');
    solInput.addEventListener('input', function() {
        if (isUpdatingFromBoard) return;
        const text = this.value.trim();
        if (savedStartFen === 'start') editorGame.reset(); else editorGame.load(savedStartFen);
        if (text === '') { editorBoard.position(savedStartFen); return; }
        const moves = text.split(/\s+/);
        try { for (let m of moves) { editorGame.move(m, {loose: true}); } editorBoard.position(editorGame.fen()); } catch(e) {}
    });

    // Показувати редактор лише в режимі ?admin=1
    if (typeof IS_ADMIN_MODE !== 'undefined' && IS_ADMIN_MODE) {
        const edBtn = document.getElementById('editorTabBtn');
        const edWrap = document.getElementById('editCurrentTaskWrap');
        if (edBtn) edBtn.style.display = 'inline-block';
        if (edWrap) edWrap.style.display = 'block';
    }

    const savedTab = localStorage.getItem('activeTab');
    const allowedTabs = (typeof IS_ADMIN_MODE !== 'undefined' && IS_ADMIN_MODE) ? ['editor', 'trainer', 'stats'] : ['trainer', 'stats'];
    const initialTab = (savedTab && allowedTabs.includes(savedTab)) ? savedTab : 'trainer';

    if (initialTab === 'editor') {
        restoreEditorPosition();
    }
    showTab(initialTab);

    initDB().then(async () => {
        const lastFile = await loadFileFromDB();
        if (lastFile) {
            const savedPage = localStorage.getItem('lastPdfPage');
            if (savedPage) pageNum = parseInt(savedPage);
            processFile(lastFile);
        } else {
            const targetTask = (initialTab === 'editor' && editingTaskId !== null)
                ? tasks.find(t => t.id === editingTaskId)
                : (tasks.length > 0 ? (getTrainerTasks()[currentTaskIndex] || tasks[0]) : null);
            if (typeof syncPdfToTask === 'function' && targetTask) {
                syncPdfToTask(targetTask);
            }
        }
    });

    document.addEventListener('keydown', (e) => {
        if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') return;
        
        if (document.getElementById('editorTab').classList.contains('active')) {
            if (e.key === 'ArrowLeft') {
                if (e.shiftKey && pdfDoc) changePdfPage(-1); // Shift+Arrow for PDF
                else if (typeof editorChangeTask === 'function') editorChangeTask(-1);
            }
            if (e.key === 'ArrowRight') {
                if (e.shiftKey && pdfDoc) changePdfPage(1); // Shift+Arrow for PDF
                else if (typeof editorChangeTask === 'function') editorChangeTask(1);
            }
        } else if (document.getElementById('trainerTab').classList.contains('active')) {
            if (e.key === 'ArrowLeft') {
                const prevBtn = document.getElementById('prevBtn');
                if (prevBtn && prevBtn.style.visibility !== 'hidden') prevBtn.click();
            } else if (e.key === 'ArrowRight') {
                const nextBtn = document.getElementById('nextBtn');
                if (nextBtn && nextBtn.style.visibility !== 'hidden') nextBtn.click();
            } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
                if (typeof showVisualHint === 'function') showVisualHint();
            } else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
                if (!isBlitzMode && !isOnlineGameActive && typeof loadCurrentTask === 'function') loadCurrentTask();
            } else if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') {
                if (typeof flipTrainerBoard === 'function') flipTrainerBoard();
            } else if (e.key === ' ' && typeof nextTaskTimeout !== 'undefined' && nextTaskTimeout) {
                e.preventDefault();
                clearTimeout(nextTaskTimeout);
                nextTaskTimeout = null;
                const nextBtn = document.getElementById('nextBtn');
                if (nextBtn && nextBtn.style.visibility !== 'hidden') nextBtn.click();
            }
        }
    });

    // Mobile: prevent scrolling when touching the board
    const boards = ['trainerBoard', 'editorBoard'];
    boards.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('touchstart', (e) => {
                if (e.target.closest('.piece-417db')) {
                    // If touching a piece, we might want to prevent scroll, 
                    // but chessboardjs usually handles this. 
                    // We add it just in case some browsers are stubborn.
                }
            }, {passive: false});
        }
    });

    window.addEventListener('orientationchange', () => {
        setTimeout(() => {
            if (trainerBoard) trainerBoard.resize();
            if (editorBoard) editorBoard.resize();
        }, 200);
    });
};

// === ТАБИ ТА НАВІГАЦІЯ ===
function showTab(n) { 
    if (document.getElementById('editorTab')?.classList.contains('active') && n !== 'editor') {
        if (typeof checkUnsavedChangesBeforeSwitch === 'function' && !checkUnsavedChangesBeforeSwitch()) {
            return;
        }
    }
    localStorage.setItem('activeTab', n);
    document.querySelectorAll('.tab-content').forEach(e => e.classList.remove('active')); 
    document.querySelectorAll('.tab-btn').forEach(e => e.classList.remove('active'));
    
    const tabEl = document.getElementById(n + 'Tab');
    if (tabEl) tabEl.classList.add('active');
    
    const btns = document.querySelectorAll('.header-nav .tab-btn');
    
    if (n === 'editor') { 
        const edBtn = document.getElementById('editorTabBtn');
        if (edBtn) edBtn.classList.add('active'); 
        setTimeout(() => {
            if (editorBoard) editorBoard.resize();
            if (editingTaskId === null && tasks.length > 0) {
                restoreEditorPosition();
            }
        }, 100); 
    } else if (n === 'trainer') { 
        const trBtn = document.getElementById('trainerTabBtn');
        if (trBtn) trBtn.classList.add('active'); 
        setTimeout(()=>{
            if (trainerBoard) trainerBoard.resize();
            if(!isBlitzMode && !isOnlineGameActive) loadCurrentTask();
            if (typeof fixBoardNotationLatin === 'function') fixBoardNotationLatin('trainerBoard');
        }, 100); 
    } else if (n === 'stats') {
        const stBtn = document.getElementById('statsTabBtn');
        if (stBtn) stBtn.classList.add('active');
        if (typeof renderPersonalStats === 'function') renderPersonalStats();
        if (typeof loadStats === 'function') loadStats();
    }
}

function restoreEditorPosition() {
    if (!tasks || tasks.length === 0) return;
    const savedEditorId = localStorage.getItem('lastEditorTaskId');
    const savedEditorIdx = localStorage.getItem('lastEditorTaskIndex');
    let targetIdx = -1;
    if (savedEditorId) {
        const found = tasks.findIndex(t => String(t.id) === String(savedEditorId));
        if (found !== -1) targetIdx = found;
    }
    if (targetIdx === -1 && savedEditorIdx !== null && !isNaN(parseInt(savedEditorIdx))) {
        const idx = parseInt(savedEditorIdx);
        if (idx >= 0 && idx < tasks.length) targetIdx = idx;
    }
    if (targetIdx === -1) {
        const tList = typeof getTrainerTasks === 'function' ? getTrainerTasks() : tasks;
        const currentTrainerTask = (tList && tList[currentTaskIndex]) || tasks[0];
        if (currentTrainerTask) {
            targetIdx = tasks.findIndex(t => t.id === currentTrainerTask.id);
        }
        if (targetIdx === -1) targetIdx = 0;
    }
    if (typeof loadTaskIntoEditor === 'function') {
        loadTaskIntoEditor(targetIdx, true);
    }
}

// === PERSISTENCE & DB ===
function initDB() {
    return new Promise((resolve) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (e) => {
            db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        };
        request.onsuccess = (e) => { db = e.target.result; resolve(); };
        request.onerror = () => resolve();
    });
}
async function saveFileToDB(file) { if (!db) return; const tx = db.transaction(STORE_NAME, 'readwrite'); tx.objectStore(STORE_NAME).put(file, 'file'); }
async function loadFileFromDB() { if (!db) return null; return new Promise((resolve) => { const tx = db.transaction(STORE_NAME, 'readonly'); const req = tx.objectStore(STORE_NAME).get('file'); req.onsuccess = () => resolve(req.result); req.onerror = () => resolve(null); }); }

function loadTasksFromStorage() { 
    const s = localStorage.getItem('chessTasks'); 
    const savedMode = localStorage.getItem('taskOrderMode');
    if (savedMode) taskOrderMode = savedMode;
    const savedCat = localStorage.getItem('trainerActiveCategory');
    if (savedCat && (savedCat === 'all' || (typeof CATEGORY_NAMES !== 'undefined' && CATEGORY_NAMES[savedCat]))) {
        activeCategory = savedCat;
    }
    if (s) { try { tasks = JSON.parse(s); } catch(e) {} }
    
    const restoreTaskPosition = () => {
        const tList = typeof getTrainerTasks === 'function' ? getTrainerTasks() : tasks;
        const savedIndex = localStorage.getItem('lastTaskIndex');
        const savedId = localStorage.getItem('lastTaskId');
        if (savedId && tList.length > 0) {
            const found = tList.findIndex(t => String(t.id) === String(savedId));
            if (found !== -1) currentTaskIndex = found;
            else if (savedIndex !== null && !isNaN(parseInt(savedIndex))) currentTaskIndex = Math.min(Math.max(0, parseInt(savedIndex)), tList.length - 1);
        } else if (savedIndex !== null && !isNaN(parseInt(savedIndex)) && tList.length > 0) {
            currentTaskIndex = Math.min(Math.max(0, parseInt(savedIndex)), tList.length - 1);
        }
    };
    restoreTaskPosition();

    const tasksUrl = window.location.protocol === 'file:' ? 'http://127.0.0.1:5003/tasks.json?t=' + Date.now() : './tasks.json?t=' + Date.now();
    fetch(tasksUrl)
        .then(res => res.json()).then(fileTasks => {
            if (Array.isArray(fileTasks) && fileTasks.length > 0) {
                const isDifferent = tasks.length === 0 || fileTasks.length !== tasks.length || JSON.stringify(fileTasks) !== JSON.stringify(tasks);
                if (isDifferent) {
                    tasks = fileTasks;
                    try { localStorage.setItem('chessTasks', JSON.stringify(tasks)); } catch(e) {}
                    restoreTaskPosition();
                    if (typeof updateRewardUI === 'function') updateRewardUI();
                    if (document.getElementById('editorTab')?.classList.contains('active')) {
                        restoreEditorPosition();
                    } else {
                        loadCurrentTask();
                    }
                }
            }
        })
        .catch(() => { if (tasks.length === 0) attemptRecovery(); });
}

function saveTasksToStorage() { 
    try { localStorage.setItem('chessTasks', JSON.stringify(tasks)); } catch(e) {}
    if (tasks.length === 0) return;
    if (typeof IS_STATIC_HOST !== 'undefined' && IS_STATIC_HOST) return;
    if (typeof IS_ADMIN_MODE !== 'undefined' && !IS_ADMIN_MODE) return;
    const API_BASE = window.location.protocol === 'file:' ? 'http://127.0.0.1:5003' : '';
    fetch(API_BASE + '/save_tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tasks) }).catch(e => {});
}

function attemptRecovery() {
    const loadScript = (src) => new Promise((resolve) => { const s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = resolve; document.head.appendChild(s); });
    Promise.all([loadScript('tasks_class1.js'), loadScript('tasks_class2.js')]).then(() => {
        if (typeof tasks_class1 !== 'undefined') tasks = tasks.concat(tasks_class1);
        if (typeof tasks_class2 !== 'undefined') tasks = tasks.concat(tasks_class2);
        if (tasks.length > 0) { saveTasksToStorage(); currentTaskIndex = Math.floor(Math.random() * tasks.length); loadCurrentTask(); showTab('trainer'); }
    });
}

// === UTILS ===
function initCategoryDropdown() {
    const select = document.getElementById('taskCategory');
    if (select) {
        select.innerHTML = '';
        for (const key in CATEGORY_NAMES) {
            const option = document.createElement('option'); option.value = key; option.textContent = CATEGORY_NAMES[key];
            select.appendChild(option);
        }
    }
}
function initTrainerCategoryDropdown() {
    const select = document.getElementById('trainerCategory');
    if (select) {
        select.innerHTML = '<option value="all">📚 Всі категорії</option>';
        for (const key in CATEGORY_NAMES) {
            const option = document.createElement('option'); option.value = key; option.textContent = CATEGORY_NAMES[key];
            select.appendChild(option);
        }
        const savedCat = localStorage.getItem('trainerActiveCategory');
        if (savedCat && (savedCat === 'all' || CATEGORY_NAMES[savedCat])) {
            activeCategory = savedCat;
            select.value = savedCat;
        }
    }
}
function filterPracticeTasks() { 
    activeCategory = document.getElementById('trainerCategory').value; 
    localStorage.setItem('trainerActiveCategory', activeCategory);
    currentTaskIndex = 0; 
    loadCurrentTask(); 
}
function getTrainerTasks() { 
    if (activeCategory === 'all') return tasks;
    if (activeCategory === 'grade_1') return tasks.filter(t => !t.category || t.category === 'class1');
    if (activeCategory === 'grade_2') return tasks.filter(t => t.category && (t.category.startsWith('win_') || t.category.startsWith('mate2_')));
    if (activeCategory === 'grade_3') return tasks.filter(t => t.category && t.category.startsWith('class3'));
    if (activeCategory === 'grade_4') return tasks.filter(t => t.category && t.category.startsWith('class4'));
    return tasks.filter(t => {
        const cat = t.category || 'class1';
        return cat === activeCategory;
    }); 
}
function autoJump() { clearTimeout(jumpTimeout); jumpTimeout = setTimeout(() => { const valStr = document.getElementById("jumpInput").value.trim(); if (!valStr) return; const val = parseInt(valStr); const tList = getTrainerTasks(); let foundIndex = tList.findIndex(t => String(t.title) === valStr); if (foundIndex !== -1) { currentTaskIndex = foundIndex; loadCurrentTask(); } else if (!isNaN(val) && val > 0 && val <= tList.length) { currentTaskIndex = val - 1; loadCurrentTask(); } }, 800); }

function handleVisualCastling(board, source, target, piece) {
    if (piece !== 'wK' && piece !== 'bK') return;
    const sourceFile = source.charCodeAt(0); const targetFile = target.charCodeAt(0); const rank = source[1];
    if (Math.abs(sourceFile - targetFile) > 1) {
        const currentPos = board.position();
        if (targetFile > sourceFile) { const rs = 'h' + rank, rt = 'f' + rank; if (currentPos[rs]) { const r = currentPos[rs]; delete currentPos[rs]; currentPos[rt] = r; board.position(currentPos, false); } }
        else { const rs = 'a' + rank, rt = 'd' + rank; if (currentPos[rs]) { const r = currentPos[rs]; delete currentPos[rs]; currentPos[rt] = r; board.position(currentPos, false); } }
    }
}

function clearMateTimeouts() { mateTimeouts.forEach(t => clearTimeout(t)); mateTimeouts = []; }
function clearHighlights() {
    $('#trainerBoard').find('div[class^="square-"], div[class*=" square-"]').removeClass('highlight-source highlight-target highlight-king-mate highlight-attacker highlight-threat highlight-blocked highlight-win square-selected legal-move-dot highlight-last-move');
}

function visualizeMate() {
    clearMateTimeouts(); const tList = getTrainerTasks(); const task = tList[currentTaskIndex]; const victimPiece = task.turn === 'w' ? 'bK' : 'wK'; const pos = trainerBoard.position();
    let kingSq = null; for (const sq in pos) { if (pos[sq] === victimPiece) { kingSq = sq; break; } }
    if (!kingSq) return;
    mateTimeouts.push(setTimeout(() => highlightSquare(kingSq, 'highlight-king-mate'), 200));
    const sequence = task.solution.replace(/,/g, ' ').split(/\s+/).filter(m => m.length > 0);
    const lastMove = sequence[sequence.length - 1];
    if (lastMove) { const attackerSq = lastMove.substring(2, 4); mateTimeouts.push(setTimeout(() => highlightSquare(attackerSq, 'highlight-attacker'), 800)); }
    mateTimeouts.push(setTimeout(() => {
        const files = "abcdefgh"; const kFileIdx = files.indexOf(kingSq[0]); const kRank = parseInt(kingSq[1]);
        for (let f = -1; f <= 1; f++) {
            for (let r = -1; r <= 1; r++) {
                if (f === 0 && r === 0) continue;
                const nF = kFileIdx + f; const nR = kRank + r;
                if (nF >= 0 && nF < 8 && nR >= 1 && nR <= 8) {
                    const nSq = files[nF] + nR; const p = pos[nSq];
                    if (p && p.charAt(0) === victimPiece.charAt(0)) highlightSquare(nSq, 'highlight-blocked'); else highlightSquare(nSq, 'highlight-threat');
                }
            }
        }
    }, 1500));
}

function visualizeWin() {
    clearMateTimeouts(); const tList = getTrainerTasks(); const task = tList[currentTaskIndex];
    const seq = task.solution.replace(/,/g, ' ').split(/\s+/).filter(m => m.length > 0);
    const lastMove = seq[seq.length - 1]; if (lastMove) { const tSq = lastMove.substring(2, 4); mateTimeouts.push(setTimeout(() => highlightSquare(tSq, 'highlight-win'), 200)); }
}

function highlightSquare(sq, cls) { const $b = $('#trainerBoard'); let $s = $b.find('.square-' + sq); if (!$s.length) $s = $b.find('[data-square="' + sq + '"]'); $s.addClass(cls); }

function triggerPenalty() {
    isBoardFrozen = true; const sm = document.getElementById('statusMessage'); sm.textContent = '⛔ Не вгадуй! Подумай (3 сек)...'; sm.className = 'status-msg error'; playSound('wrong');
    if (typeof triggerBoardShake === 'function') triggerBoardShake();
    if (!isBlitzMode) { currentRewardStreak = 0; updateRewardUI(); }
    setTimeout(() => { isBoardFrozen = false; sm.textContent = ''; }, 3000);
}

function announceInvalidMove(pieceCode, from, to) {
    const msg = (typeof explainInvalidMove === 'function')
        ? explainInvalidMove(pieceCode, from, to)
        : "Недопустимий хід.";
    const sm = document.getElementById('statusMessage');
    if (sm) { sm.textContent = msg; sm.className = 'status-msg error'; }
    if ('speechSynthesis' in window) { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(msg); u.lang = 'uk-UA'; window.speechSynthesis.speak(u); }
}

function injectCustomStyles() {
    const style = document.createElement('style');
    style.innerHTML = `
        #trainerBoard .notation, #editorBoard .notation {
            font-family: "Inter", "Helvetica Neue", Arial, sans-serif !important;
            font-weight: 700 !important;
            letter-spacing: 0 !important;
        }
        @keyframes pulse-mate { 0% { box-shadow: inset 0 0 20px rgba(255, 0, 0, 0.8); } 50% { box-shadow: inset 0 0 50px rgba(255, 0, 0, 1); } 100% { box-shadow: inset 0 0 20px rgba(255, 0, 0, 0.8); } }
        .highlight-king-mate { background-color: rgba(255, 0, 0, 0.6) !important; animation: pulse-mate 1s infinite; z-index: 100; }
        .highlight-attacker { background-color: rgba(255, 165, 0, 0.6) !important; box-shadow: inset 0 0 20px rgba(255, 165, 0, 0.8) !important; z-index: 100; }
        .highlight-threat { background-color: rgba(255, 0, 0, 0.4) !important; transition: background-color 0.5s; z-index: 100; }
        .highlight-blocked { background-color: rgba(100, 100, 100, 0.6) !important; transition: background-color 0.5s; z-index: 100; }
        .highlight-win { background-color: rgba(50, 205, 50, 0.6) !important; box-shadow: inset 0 0 20px rgba(50, 205, 50, 0.8) !important; animation: pulse-mate 1s infinite; z-index: 100; }
        .square-selected { box-shadow: inset 0 0 0 4px #38bdf8 !important; background-color: rgba(56, 189, 248, 0.35) !important; }
        .highlight-last-move { background-color: rgba(250, 204, 21, 0.35) !important; }
        .legal-move-dot { position: relative; }
        .legal-move-dot::after { content: ''; position: absolute; top: 50%; left: 50%; width: 28%; height: 28%; transform: translate(-50%, -50%); border-radius: 50%; background: rgba(15, 23, 42, 0.45); pointer-events: none; z-index: 50; }
    `;
    document.head.appendChild(style);
}

function getChessProgress() {
    try { return JSON.parse(localStorage.getItem('chessProgress') || '{}'); } catch(e) { return {}; }
}
function recordTaskResult(taskId, solved) {
    if (!taskId) return;
    const p = getChessProgress();
    const key = String(taskId);
    if (!p[key]) p[key] = { solved: 0, failed: 0, lastSeen: 0 };
    if (solved) p[key].solved++;
    else p[key].failed++;
    p[key].lastSeen = Date.now();
    try { localStorage.setItem('chessProgress', JSON.stringify(p)); } catch(e) {}
    updateRewardUI();
}
function updateRewardUI() {
    const el = document.getElementById('rewardStreakCount');
    if (el) el.innerText = `${currentRewardStreak} / ${REWARD_TARGET}`;
    const solvedEl = document.getElementById('solvedTotalCount');
    if (solvedEl) {
        const p = getChessProgress();
        const solvedCount = Object.values(p).filter(v => v && v.solved > 0).length;
        const total = tasks.length || 1110;
        solvedEl.innerText = `${solvedCount} / ${total}`;
    }
}
function renderPersonalStats() {
    const sumEl = document.getElementById('personalStatsSummary');
    const catEl = document.getElementById('personalStatsCategories');
    const revBtn = document.getElementById('reviewMistakesBtn');
    if (!sumEl || !catEl) return;
    const p = getChessProgress();
    let solvedUnique = 0, totalSolved = 0, totalFailed = 0, mistakesCount = 0;
    const mistakeIds = [];
    for (const [id, v] of Object.entries(p)) {
        if (!v) continue;
        if (v.solved > 0) solvedUnique++;
        totalSolved += (v.solved || 0);
        totalFailed += (v.failed || 0);
        if (v.failed > 0 && v.solved === 0) { mistakesCount++; mistakeIds.push(id); }
    }
    const attempts = totalSolved + totalFailed;
    const acc = attempts > 0 ? Math.round((totalSolved / attempts) * 100) : 0;
    const total = tasks.length || 1110;
    sumEl.innerHTML = `
        <div style="background: rgba(16,185,129,0.12); border: 1px solid var(--success-color); padding: 14px; border-radius: 10px; text-align: center;">
            <div style="font-size: 12px; color: var(--text-secondary);">Розв'язано задач</div>
            <div style="font-size: 1.6rem; font-weight: 800; color: var(--success-color);">${solvedUnique} / ${total}</div>
        </div>
        <div style="background: rgba(59,130,246,0.12); border: 1px solid var(--accent-color); padding: 14px; border-radius: 10px; text-align: center;">
            <div style="font-size: 12px; color: var(--text-secondary);">Точність</div>
            <div style="font-size: 1.6rem; font-weight: 800; color: #38bdf8;">${acc}%</div>
        </div>
        <div style="background: rgba(245,158,11,0.12); border: 1px solid var(--warning-color); padding: 14px; border-radius: 10px; text-align: center;">
            <div style="font-size: 12px; color: var(--text-secondary);">Потребують повторення</div>
            <div style="font-size: 1.6rem; font-weight: 800; color: var(--warning-color);">${mistakesCount}</div>
        </div>
    `;
    if (revBtn) revBtn.style.display = mistakesCount > 0 ? 'inline-block' : 'none';

    const grades = [
        { label: '1 КЛАС (Мат в 1 хід)', filter: t => !t.category || t.category === 'class1' },
        { label: '2 КЛАС (Виграш фігур і мат у 2 ходи)', filter: t => t.category && (t.category.startsWith('win_') || t.category.startsWith('mate2_')) },
        { label: '3 КЛАС (Жертви, мати у 2 ходи, пат)', filter: t => t.category && t.category.startsWith('class3') },
        { label: '4 КЛАС (Тактика, виграш фігур, ендшпіль)', filter: t => t.category && t.category.startsWith('class4') }
    ];
    catEl.innerHTML = grades.map(g => {
        const list = tasks.filter(g.filter);
        const done = list.filter(t => p[String(t.id)] && p[String(t.id)].solved > 0).length;
        const pct = list.length ? Math.round((done / list.length) * 100) : 0;
        return `<div style="margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 4px;">
                <span>${g.label}</span><span><b>${done}</b> / ${list.length} (${pct}%)</span>
            </div>
            <div style="height: 8px; background: rgba(255,255,255,0.08); border-radius: 99px; overflow: hidden;">
                <div style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, #3b82f6, #10b981);"></div>
            </div>
        </div>`;
    }).join('');
}
function startReviewMistakes() {
    const p = getChessProgress();
    const firstMistakeIdx = tasks.findIndex(t => p[String(t.id)] && p[String(t.id)].failed > 0 && p[String(t.id)].solved === 0);
    if (firstMistakeIdx === -1) { alert('Немає невиправлених помилок! Чудова робота!'); return; }
    activeCategory = 'all';
    const sel = document.getElementById('trainerCategory');
    if (sel) sel.value = 'all';
    currentTaskIndex = firstMistakeIdx;
    showTab('trainer');
}
function resetPersonalProgress() {
    if (!confirm('Скинути всю особисту статистику розв’язаних задач?')) return;
    localStorage.removeItem('chessProgress');
    currentRewardStreak = 0;
    updateRewardUI();
    renderPersonalStats();
}
function showRewardOverlay() { const word = SECRET_WORDS[Math.floor(Math.random() * SECRET_WORDS.length)] + '-' + Math.floor(Math.random() * 90 + 10); document.getElementById('rewardCodeText').innerText = word; document.getElementById('rewardOverlay').style.display = 'flex'; playSound('win'); }

function createPromotionModal() {
    const m = document.createElement('div'); m.id = 'promotionModal'; m.style.cssText = 'display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:2000; justify-content:center; align-items:center;';
    m.innerHTML = `<div style="background:white; padding:20px; border-radius:8px; text-align:center;"><h3 style="margin-top:0;">Оберіть фігуру:</h3><div id="promotionOptions" style="display:flex; gap:15px;"></div></div>`;
    document.body.appendChild(m);
}

function showPromotionModal(color, callback) {
    const m = document.getElementById('promotionModal'); const c = document.getElementById('promotionOptions'); c.innerHTML = '';
    ['q', 'r', 'b', 'n'].forEach(p => { const img = document.createElement('img'); img.src = pieceTheme(color + p.toUpperCase()); img.style.cssText = 'width:60px; cursor:pointer;'; img.onclick = () => { m.style.display = 'none'; callback(p); }; c.appendChild(img); });
    m.style.display = 'flex';
}

function initCropSelection() {
    const wrapper = document.querySelector('.ref-image-wrapper'); const box = document.getElementById('selectionBox'); const img = document.getElementById('referenceImage');
    if (!wrapper || !box || !img) return;
    wrapper.addEventListener('mousedown', (e) => { if (img.style.display === 'none' || e.target.closest('#zoomOverlay')) return; e.preventDefault(); const r = img.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; isSelecting = true; startX = e.clientX - r.left; startY = e.clientY - r.top; box.style.left = (img.offsetLeft + startX) + 'px'; box.style.top = (img.offsetTop + startY) + 'px'; box.style.width = '0px'; box.style.height = '0px'; box.style.display = 'block'; });
    window.addEventListener('mousemove', (e) => { if (!isSelecting) return; const r = img.getBoundingClientRect(); let cX = Math.max(0, Math.min(e.clientX - r.left, r.width)); let cY = Math.max(0, Math.min(e.clientY - r.top, r.height)); box.style.left = (img.offsetLeft + Math.min(cX, startX)) + 'px'; box.style.top = (img.offsetTop + Math.min(cY, startY)) + 'px'; box.style.width = Math.abs(cX - startX) + 'px'; box.style.height = Math.abs(cY - startY) + 'px'; });
    window.addEventListener('mouseup', () => { if (!isSelecting) return; isSelecting = false; box.style.display = 'none'; const w = parseInt(box.style.width), h = parseInt(box.style.height); if (w > 10 && h > 10) showCutOut(parseInt(box.style.left) - img.offsetLeft, parseInt(box.style.top) - img.offsetTop, w, h); });
}

function showCutOut(x, y, w, h) { 
    lastCropParams = { x, y, w, h }; const img = document.getElementById('referenceImage'); const overlay = document.getElementById('zoomOverlay'); const zImg = document.getElementById('zoomedImage'); 
    const sX = img.naturalWidth / img.width, sY = img.naturalHeight / img.height; const zF = (document.querySelector('.reference-panel').clientWidth - 20) / (w * sX); 
    overlay.style.width = (document.querySelector('.reference-panel').clientWidth - 20) + 'px'; overlay.style.height = (h * sY * zF) + 'px'; overlay.style.display = 'block'; 
    zImg.src = img.src; zImg.style.width = (img.naturalWidth * zF) + 'px'; zImg.style.height = (img.naturalHeight * zF) + 'px'; zImg.style.left = `-${x * sX * zF}px`; zImg.style.top = `-${y * sY * zF}px`; 
}

function closeZoomOverlay() { const el = document.getElementById('zoomOverlay'); if (el) el.style.display = 'none'; }
function editCurrentTask() { 
    if(!tasks.length) return; 
    let t; 
    if (isBlitzMode) { 
        if (!blitzTasks.length) return; 
        t = blitzTasks[blitzGlobalTaskIndex]; 
    } else { 
        const tList = getTrainerTasks(); 
        t = tList[currentTaskIndex]; 
    } 
    let baseIndex = tasks.findIndex(x => x.id === t.id); 
    if(baseIndex === -1) baseIndex = 0; 
    if (typeof loadTaskIntoEditor === 'function') {
        loadTaskIntoEditor(baseIndex, true);
    }
    showTab('editor');
}
function deleteCurrentTask() { if (isBlitzMode) { alert("Не можна видаляти під час бліц-гри."); return; } if(confirm("Видалити цю задачу назавжди?")) { const tList = getTrainerTasks(); const taskToDelete = tList[currentTaskIndex]; const globalIndex = tasks.findIndex(t => t.id === taskToDelete.id); if (globalIndex !== -1) { tasks.splice(globalIndex, 1); if(currentTaskIndex >= tList.length - 1) currentTaskIndex--; if(currentTaskIndex < 0) currentTaskIndex = 0; saveTasksToStorage(); loadCurrentTask(); } } }
function downloadTasks() { const d = JSON.stringify(tasks, null, 2); const a = document.createElement('a'); a.href = 'data:application/json;charset=utf-8,'+ encodeURIComponent(d); a.download = 'tasks.json'; a.click(); }
function removeDuplicates() {
    if (tasks.length === 0) { alert("Список пустий."); return; }
    const uniqueTasks = []; const seenSignatures = new Set(); let duplicatesCount = 0;
    for (const t of tasks) { const signature = (t.simpleFen || t.fen) + "|" + t.title + "|" + t.solution; if (!seenSignatures.has(signature)) { seenSignatures.add(signature); uniqueTasks.push(t); } else duplicatesCount++; }
    if (duplicatesCount > 0) { if (confirm(`Знайдено ${duplicatesCount} дублікатів. Видалити?`)) { tasks = uniqueTasks; currentTaskIndex = Math.floor(Math.random() * tasks.length); saveTasksToStorage(); loadCurrentTask(); alert("Готово!"); } } else alert("Дублікатів не знайдено.");
}

function uploadTasks(i) {
    const f = i.files[0]; 
    if (!f) return; 
    const r = new FileReader(); 
    r.onload = e => { 
        try { 
            const n = JSON.parse(e.target.result); 
            if (confirm(`Знайдено ${n.length} задач. Замінити всі існуючі?`)) {
                tasks = n;
                currentTaskIndex = Math.floor(Math.random() * tasks.length);
                alert("Список замінено!");
            } else {
                tasks = tasks.concat(n);
                alert("Додано до списку.");
            }
            saveTasksToStorage(); 
            loadCurrentTask(); 
            showTab('trainer'); 
        } catch(x) { 
            alert('Помилка обробки файлу'); 
        } 
    }; 
    r.readAsText(f); 
    i.value = '';
}

function showVisualHint() {
    const tList = getTrainerTasks();
    if (tList.length === 0) return;
    const task = isBlitzMode ? blitzTasks[blitzGlobalTaskIndex] : tList[currentTaskIndex];
    if (!task || !task.solution) return;
    const seq = task.solution.replace(/,/g, ' ').split(/\s+/).filter(m => m.length > 0);
    if (currentMoveStep >= seq.length) return;
    if (isBlitzMode) blitzHintUsed = true; 
    if (!isBlitzMode) { hintUsedInPractice = true; currentRewardStreak = 0; updateRewardUI(); }
    const nextMove = seq[currentMoveStep];
    const sourceSquare = nextMove.substring(0, 2);
    const targetSquare = nextMove.substring(2, 4);
    clearHighlights();
    highlightSquare(sourceSquare, 'highlight-source');
    highlightSquare(targetSquare, 'highlight-target');
    const sm = document.getElementById('statusMessage');
    if (sm) {
        sm.textContent = `💡 Підказка: ${sourceSquare} ➔ ${targetSquare}`;
        sm.className = 'status-msg';
        sm.style.color = 'var(--warning-color)';
    }
    clearTimeout(hintTimeout);
    hintTimeout = setTimeout(() => {
        clearHighlights();
        if (sm && sm.textContent.startsWith('💡')) { sm.textContent = ''; sm.style.color = ''; }
    }, 3500);
}

function resetTasksDatabase() {
    if (!confirm('Це спробує заново завантажити задачі з файлів. Продовжити?')) return;
    localStorage.removeItem('chessTasks');
    tasks = [];
    const loadScript = (src) => new Promise((resolve) => {
        const s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = resolve; document.head.appendChild(s);
    });
    Promise.all([loadScript('tasks_class1.js'), loadScript('tasks_class2.js')]).then(() => {
        if (typeof tasks_class1 !== 'undefined') tasks = tasks.concat(tasks_class1);
        if (typeof tasks_class2 !== 'undefined') tasks = tasks.concat(tasks_class2);
        if (tasks.length > 0) {
            currentTaskIndex = Math.floor(Math.random() * tasks.length);
            saveTasksToStorage(); loadCurrentTask(); showTab('trainer'); alert(`Успішно відновлено ${tasks.length} задач!`);
        } else {
            alert('Не вдалося знайти задачі у файлах.');
        }
    });
}


// === WOW-EFFECT UI: THEMES, GRADE PILLS, CONFETTI, PWA INSTALL & FEEDBACK ===
const BOARD_THEMES = ['nizami', 'emerald', 'blue', 'slate', 'classic'];
const BOARD_THEME_LABELS = {
    nizami: 'Nizami Royal',
    emerald: 'Смарагд',
    blue: 'Турнір',
    slate: 'Ніч',
    classic: 'Класика'
};

let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('installAppBtn');
    if (btn) btn.style.display = 'inline-flex';
});
window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    const btn = document.getElementById('installAppBtn');
    if (btn) btn.style.display = 'none';
});
function triggerPwaInstall() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.finally(() => {
        deferredInstallPrompt = null;
        const btn = document.getElementById('installAppBtn');
        if (btn) btn.style.display = 'none';
    });
}

function applySavedThemes() {
    const uiTheme = localStorage.getItem('chessUiTheme') || 'dark';
    document.body.classList.toggle('light-theme', uiTheme === 'light');
    const uiBtn = document.getElementById('uiThemeBtn');
    if (uiBtn) uiBtn.textContent = uiTheme === 'light' ? '☀️' : '🌙';

    const bTheme = localStorage.getItem('chessBoardTheme') || 'nizami';
    applyBoardThemeClass(bTheme);
}

function toggleUiTheme() {
    const isLight = document.body.classList.toggle('light-theme');
    localStorage.setItem('chessUiTheme', isLight ? 'light' : 'dark');
    const uiBtn = document.getElementById('uiThemeBtn');
    if (uiBtn) uiBtn.textContent = isLight ? '☀️' : '🌙';
}

function applyBoardThemeClass(theme) {
    BOARD_THEMES.forEach(t => document.body.classList.remove('board-' + t));
    if (theme && theme !== 'classic') {
        document.body.classList.add('board-' + theme);
    }
    const btn = document.getElementById('boardThemeBtn');
    if (btn) btn.title = 'Дошка: ' + (BOARD_THEME_LABELS[theme] || theme);
}

function cycleBoardTheme() {
    const current = localStorage.getItem('chessBoardTheme') || 'nizami';
    const next = BOARD_THEMES[(BOARD_THEMES.indexOf(current) + 1) % BOARD_THEMES.length];
    localStorage.setItem('chessBoardTheme', next);
    applyBoardThemeClass(next);
    showFloatingFeedback('🎨 ' + (BOARD_THEME_LABELS[next] || next));
}

function selectGradeQuick(grade) {
    document.querySelectorAll('#gradeQuickPills .grade-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.grade === String(grade));
    });
    const sel = document.getElementById('trainerCategory');
    if (grade === 'all') {
        activeCategory = 'all';
        if (sel) sel.value = 'all';
    } else {
        activeCategory = 'grade_' + grade;
        if (sel) sel.value = 'all';
    }
    localStorage.setItem('trainerActiveCategory', activeCategory);
    currentTaskIndex = 0;
    loadCurrentTask();
}

function showFloatingFeedback(text) {
    const el = document.getElementById('floatingFeedback');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
}

function triggerBoardShake() {
    const frame = document.getElementById('trainerBoardFrame');
    if (!frame) return;
    frame.classList.remove('shake-error');
    void frame.offsetWidth;
    frame.classList.add('shake-error');
    setTimeout(() => frame.classList.remove('shake-error'), 480);
}

function triggerBoardWinGlow(active) {
    const frame = document.getElementById('trainerBoardFrame');
    if (!frame) return;
    frame.classList.toggle('glow-win', !!active);
}

function startAutoNextBar(running) {
    const wrap = document.getElementById('autoNextBarWrap');
    const bar = document.getElementById('autoNextBar');
    if (!wrap || !bar) return;
    bar.classList.remove('running');
    if (running) {
        wrap.classList.add('active');
        void bar.offsetWidth;
        bar.classList.add('running');
    } else {
        wrap.classList.remove('active');
    }
}

function launchConfetti(big = false) {
    let canvas = document.getElementById('confettiCanvas');
    if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'confettiCanvas';
        document.body.appendChild(canvas);
    }
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#38bdf8', '#a855f7'];
    const count = big ? 110 : 55;
    const particles = [];
    for (let i = 0; i < count; i++) {
        particles.push({
            x: canvas.width * (0.25 + Math.random() * 0.5),
            y: canvas.height * 0.45,
            vx: (Math.random() - 0.5) * (big ? 16 : 11),
            vy: -Math.random() * (big ? 15 : 11) - 4,
            size: 5 + Math.random() * 6,
            color: colors[i % colors.length],
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.25,
            alpha: 1
        });
    }
    let frame = 0;
    function tick() {
        frame++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = 0;
        for (const p of particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.32;
            p.rot += p.vrot;
            if (frame > 40) p.alpha -= 0.025;
            if (p.alpha > 0 && p.y < canvas.height + 20) {
                alive++;
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
                ctx.restore();
            }
        }
        if (alive > 0 && frame < 110) {
            requestAnimationFrame(tick);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }
    requestAnimationFrame(tick);
}


// === FULLSCREEN BOARD FOCUS MODE & LIVE TURN/MOVE HUD ===
let hudTimerInterval = null;
let hudStartTime = Date.now();

function resetHudTimer() {
    hudStartTime = Date.now();
    if (hudTimerInterval) clearInterval(hudTimerInterval);
    updateTurnHud();
    hudTimerInterval = setInterval(updateTurnHud, 1000);
}

function updateTurnHud() {
    const badge = document.getElementById('hudTurnBadge');
    const counter = document.getElementById('hudMoveCounter');
    if (!badge || !counter || typeof trainerGame === 'undefined' || !trainerGame) return;

    const turn = trainerGame.turn();
    const isWhite = turn === 'w';
    const historyLen = trainerGame.history ? trainerGame.history().length : 0;
    const moveNum = Math.floor(historyLen / 2) + 1;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - hudStartTime) / 1000));
    const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const ss = String(elapsedSec % 60).padStart(2, '0');

    badge.classList.toggle('turn-w', isWhite);
    badge.classList.toggle('turn-b', !isWhite);

    if (typeof isOnlineGameActive !== 'undefined' && isOnlineGameActive) {
        const myTurn = turn === onlineMyColor;
        const icon = isWhite ? '⚪' : '⚫';
        badge.textContent = myTurn ? `${icon} ВАШ ХІД` : `${icon} ХІД СУПЕРНИКА`;
    } else {
        badge.textContent = isWhite ? '⚪ ХІД БІЛИХ' : '⚫ ХІД ЧОРНИХ';
    }
    counter.textContent = `Хід #${moveNum} · ${mm}:${ss}`;
}

function toggleFocusBoardMode() {
    const active = document.body.classList.toggle('focus-board-mode');
    const btn = document.getElementById('focusBoardBtn');
    if (btn) btn.classList.toggle('active', active);
    setTimeout(() => {
        if (typeof trainerBoard !== 'undefined' && trainerBoard) {
            trainerBoard.resize();
            if (typeof fixBoardNotationLatin === 'function') fixBoardNotationLatin('trainerBoard');
        }
    }, 80);
}
