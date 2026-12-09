/* ==========================================
   РЕДАКТОР, PDF ТА РОЗПІЗНАВАННЯ
   ========================================== */

function initEditor() { 
    editorGame.reset(); 
    editorBoard = Chessboard('editorBoard', { 
        draggable: true, 
        dropOffBoard: 'trash', 
        sparePieces: true, 
        position: 'start', 
        pieceTheme: pieceTheme,
        showNotation: true,
        onDragStart: onEditorDragStart, 
        onDrop: onEditorDrop 
    });
    if (typeof fixBoardNotationLatin === 'function') {
        setTimeout(() => fixBoardNotationLatin('editorBoard'), 200);
    } 
    
    // Права кнопка миші по клітинці - миттєво прибрати зайву фігуру без втрати ходів
    $('#editorBoard').off('contextmenu').on('contextmenu', '.square-55d63', function(e) {
        e.preventDefault();
        const sq = $(this).attr('data-square') || $(this).attr('class').match(/square-([a-h][1-8])/)?.[1];
        if (!sq) return;
        const pos = editorBoard.position();
        if (pos[sq]) {
            delete pos[sq];
            editorBoard.position(pos, false);
            setTimeout(() => {
                savedStartFen = editorBoard.fen();
                const turn = document.getElementById('turnColor')?.value || 'w';
                try {
                    if (savedStartFen === 'start') editorGame.reset();
                    else editorGame.load(savedStartFen + ` ${turn} - - 0 1`);
                } catch(err) {}
            }, 50);
        }
    });

    window.addEventListener('resize', () => {
        if (editorBoard) editorBoard.resize();
    });
}

let editorMode = 'setup'; // 'setup' (розстановка фігур) або 'record' (запис ходів рішення)

function setEditorMode(mode) {
    editorMode = mode;
    const setupBtn = document.getElementById('editorModeSetupBtn');
    const recordBtn = document.getElementById('editorModeRecordBtn');
    const hintEl = document.getElementById('editorModeHint');

    if (mode === 'record') {
        if (setupBtn) {
            setupBtn.classList.remove('active');
            setupBtn.style.background = 'transparent';
            setupBtn.style.color = '#94a3b8';
        }
        if (recordBtn) {
            recordBtn.classList.add('active');
            recordBtn.style.background = 'var(--accent-color, #2563eb)';
            recordBtn.style.color = 'white';
        }
        if (hintEl) {
            hintEl.innerHTML = '🎬 <b>Режим запису:</b> Робіть легальні ходи на дошці. Нелегальні ходи повертаються назад.<br><span style="color:#38bdf8;">(Ходи додаються в рішення автоматично)</span>';
            hintEl.style.color = '#38bdf8';
        }
        $('.spare-pieces-7492f').hide();
        initEditorGameForRecording();
    } else {
        if (recordBtn) {
            recordBtn.classList.remove('active');
            recordBtn.style.background = 'transparent';
            recordBtn.style.color = '#94a3b8';
        }
        if (setupBtn) {
            setupBtn.classList.add('active');
            setupBtn.style.background = 'var(--accent-color, #2563eb)';
            setupBtn.style.color = 'white';
        }
        if (hintEl) {
            hintEl.innerHTML = '🛠️ <b>Режим розстановки:</b> Переміщення редагує дошку. Ходи у відповідь <u>НЕ</u> записуються.<br><span style="color:#64748b;">(ПКМ по фігурі — миттєве видалення)</span>';
            hintEl.style.color = '#94a3b8';
        }
        $('.spare-pieces-7492f').show();
        if (savedStartFen && savedStartFen !== 'start') {
            const cleanFen = savedStartFen.split(' ')[0];
            editorBoard.position(cleanFen);
        }
    }
}

function syncEditorGameToSetup() {
    const turn = document.getElementById('turnColor')?.value || 'w';
    const fen = editorBoard.fen();
    try {
        if (fen === 'start') editorGame.reset();
        else editorGame.load(`${fen} ${turn} - - 0 1`);
    } catch(err) {}
}

function setStartPosition() {
    if (editorBoard) editorBoard.start();
    editorGame.reset();
    savedStartFen = 'start';
    const sol = document.getElementById('solutionMove');
    if (sol) sol.value = '';
}

function copyFen() {
    const turn = document.getElementById('turnColor')?.value || 'w';
    const simple = editorBoard ? editorBoard.fen() : 'start';
    const fullFen = simple === 'start'
        ? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
        : `${simple} ${turn} - - 0 1`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(fullFen).then(() => alert('FEN скопійовано:\n' + fullFen)).catch(() => prompt('Скопіюйте FEN:', fullFen));
    } else {
        prompt('Скопіюйте FEN:', fullFen);
    }
}

function initEditorGameForRecording() {
    const turn = document.getElementById('turnColor')?.value || 'w';
    let baseFen = savedStartFen || editorBoard.fen();
    if (baseFen === 'start') {
        editorGame.reset();
        editorBoard.position('start');
        return;
    }
    const cleanFen = baseFen.split(' ')[0];
    try {
        editorGame.load(`${cleanFen} ${turn} - - 0 1`);
    } catch(err) {
        console.warn("Could not load FEN into editorGame:", err);
    }
    editorBoard.position(cleanFen);

    // Якщо рішення вже є, розставляємо фігури за рішенням
    const solInput = document.getElementById('solutionMove');
    const solMoves = solInput ? solInput.value.trim().split(/\s+/).filter(Boolean) : [];
    if (solMoves.length > 0) {
        try {
            for (const m of solMoves) {
                editorGame.move(m, { loose: true });
            }
            editorBoard.position(editorGame.fen());
        } catch(e) {
            editorBoard.position(cleanFen);
        }
    }
}

function undoEditorLastMove() {
    const solInput = document.getElementById('solutionMove');
    if (!solInput) return;
    let moves = solInput.value.trim().split(/\s+/).filter(Boolean);
    if (moves.length === 0) return;
    moves.pop();
    solInput.value = moves.join(' ');

    const turn = document.getElementById('turnColor')?.value || 'w';
    let baseFen = savedStartFen || 'start';
    if (baseFen === 'start') {
        editorGame.reset();
    } else {
        try {
            const cleanFen = baseFen.split(' ')[0];
            editorGame.load(`${cleanFen} ${turn} - - 0 1`);
        } catch(e) {}
    }
    for (const m of moves) {
        try { editorGame.move(m, { loose: true }); } catch(e) {}
    }
    editorBoard.position(editorGame.fen());
}

function clearEditorSolution() {
    const solInput = document.getElementById('solutionMove');
    if (solInput) solInput.value = '';
    if (savedStartFen) {
        const cleanFen = savedStartFen.split(' ')[0];
        editorBoard.position(cleanFen);
        const turn = document.getElementById('turnColor')?.value || 'w';
        try {
            if (cleanFen === 'start') editorGame.reset();
            else editorGame.load(`${cleanFen} ${turn} - - 0 1`);
        } catch(e) {}
    }
}

function onEditorDragStart(source, piece) { 
    if (editorMode === 'record') {
        // У режимі запису не можна тягнути резервні фігури
        if (source === 'spare') return false;
        // Можна тягнути тільки фігури того кольору, чия черга ходу
        if (editorGame.game_over()) return false;
        if ((editorGame.turn() === 'w' && piece.search(/^b/) !== -1) ||
            (editorGame.turn() === 'b' && piece.search(/^w/) !== -1)) {
            return false;
        }
    }
    if (!savedStartFen || savedStartFen === 'start') { 
        savedStartFen = editorBoard.fen(); 
        syncEditorGameToSetup();
    } 
}

function onEditorDrop(source, target, piece) {
    if (source === target) return;
    
    // Якщо фігуру викинули за дошку (видалення зайвої фігури)
    if (target === 'offboard') { 
        if (editorMode === 'record') {
            return 'snapback';
        }
        setTimeout(() => { 
            savedStartFen = editorBoard.fen(); 
            syncEditorGameToSetup();
        }, 50); 
        return 'trash'; 
    }

    // Якщо додали або замінили фігуру з резерву (наприклад, пішака замість слона)
    if (source === 'spare') { 
        if (editorMode === 'record') {
            return 'snapback';
        }
        setTimeout(() => { 
            savedStartFen = editorBoard.fen(); 
            syncEditorGameToSetup();
        }, 50); 
        return;
    }

    // === РЕЖИМ 1: РОЗСТАНОВКА ФІГУР (SETUP MODE) ===
    // Будь-яке переміщення фігури по дошці розглядається як редагування розстановки!
    // Якщо користувач випадково впустив фігуру на дошку, намагаючись її видалити або пересунути —
    // це оновлює позицію дошки, але ЖОДЕН ХІД НЕ ЗАПИСУЄТЬСЯ в solutionMove!
    if (editorMode === 'setup') {
        setTimeout(() => {
            savedStartFen = editorBoard.fen();
            syncEditorGameToSetup();
        }, 50);
        return; // Завершуємо — розв'язок НЕ змінюється!
    }

    // === РЕЖИМ 2: ЗАПИС РОЗВ'ЯЗКУ (RECORD MODE) ===
    if (source !== 'spare' && target !== 'offboard') {
        let promo = '';
        // Перевірка на перетворення пішака
        if ((piece === 'wP' && target[1] === '8') || (piece === 'bP' && target[1] === '1')) {
            const choice = prompt("Перетворення пішака на (q - ферзь, r - тура, b - слон, n - кінь):", "q");
            promo = (choice && ['q', 'r', 'b', 'n'].includes(choice.toLowerCase())) ? choice.toLowerCase() : 'q';
        }

        // Перевіряємо легальність ходу в шахах!
        let moveResult = null;
        try {
            moveResult = editorGame.move({ from: source, to: target, promotion: promo || 'q' });
        } catch(e) {
            moveResult = null;
        }

        // Якщо хід нелегальний за правилами шахів — повертаємо фігуру на місце!
        if (!moveResult) {
            return 'snapback';
        }

        const moveUci = source + target + (moveResult.promotion ? moveResult.promotion : '');
        const solInput = document.getElementById('solutionMove');
        let currentSol = solInput.value.trim();
        
        // Додаємо тільки легальний хід через пробіл
        solInput.value = currentSol ? (currentSol + ' ' + moveUci) : moveUci;

        // Візуально оновлюємо фігуру при перетворенні
        if (promo) {
            setTimeout(() => {
                const pos = editorBoard.position();
                delete pos[source];
                pos[target] = (piece[0] === 'w' ? 'w' : 'b') + promo.toUpperCase();
                editorBoard.position(pos);
            }, 50);
        }
    }
}

function saveTask() {
    const category = document.getElementById('taskCategory').value;
    const turn = document.getElementById('turnColor').value;
    const desc = document.getElementById('taskDesc').value;
    const solution = document.getElementById('solutionMove').value.trim();
    
    // ВАЖЛИВО: Беремо FEN початкового положення, а не поточного (яке може бути вже кінцем рішення)
    const fen = (savedStartFen && savedStartFen !== 'start') ? savedStartFen : editorBoard.fen();
    
    const userTitle = document.getElementById('taskTitle').value; 
    const title = userTitle ? userTitle : (CATEGORY_NAMES[category] || 'Шахова задача');
    
    if (!solution || solution.length < 4) { alert('Помилка: Немає рішення.'); return false; }
    
    let fullFen = fen;
    if (fullFen === 'start' || fullFen.indexOf(' ') === -1) { 
        if (fullFen === 'start') fullFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
        else {
            let castlingRights = ''; const pos = editorBoard.position();
            if (pos['e1'] === 'wK') { if (pos['h1'] === 'wR') castlingRights += 'K'; if (pos['a1'] === 'wR') castlingRights += 'Q'; }
            if (pos['e8'] === 'bK') { if (pos['h8'] === 'bR') castlingRights += 'k'; if (pos['a8'] === 'bR') castlingRights += 'q'; }
            if (castlingRights === '') castlingRights = '-';
            fullFen = fullFen + ` ${turn} ${castlingRights} - 0 1`;
        }
    }
    const taskData = { id: editingTaskId ? editingTaskId : Date.now(), fen: fullFen, simpleFen: fen, title: title, desc: desc, solution: solution, turn: turn, category: category };
    if (editingTaskId) { 
        const index = tasks.findIndex(t => t.id === editingTaskId); if (index !== -1) tasks[index] = taskData; 
        if (isBlitzMode) { const bIndex = blitzTasks.findIndex(bt => bt.id === editingTaskId); if (bIndex !== -1) { blitzTasks[bIndex] = taskData; loadBlitzTaskOnBoard(taskData); } }
        localStorage.setItem('lastEditorTaskId', editingTaskId);
        if (index !== -1) localStorage.setItem('lastEditorTaskIndex', index);
        alert(`Задача "${title}" оновлена!`); closeZoomOverlay(); 
    } else {
        tasks.push(taskData); alert(`Задача "${title}" додана!`); 
        editingTaskId = taskData.id;
        localStorage.setItem('lastEditorTaskId', taskData.id);
        localStorage.setItem('lastEditorTaskIndex', tasks.length - 1);
        editorBoard.position(savedStartFen);
        document.getElementById('solutionMove').value = '';
        document.getElementById('taskTitle').value = '';
        document.getElementById('taskDesc').value = '';
        closeZoomOverlay();
    }
    saveTasksToStorage();
    if (typeof captureTaskSnapshot === 'function') currentTaskSnapshot = captureTaskSnapshot();
    return true;
}

function uploadRefImage(input) {
    const file = input.files[0];
    if (!file) return;
    saveFileToDB(file);
    pageNum = 1;
    localStorage.setItem('lastPdfPage', 1);
    processFile(file);
}

function processFile(file) {
    if (file.type === 'application/pdf') {
        const fileReader = new FileReader();
        fileReader.onload = function() {
            const typedarray = new Uint8Array(this.result);
            pdfjsLib.getDocument(typedarray).promise.then(function(pdf) {
                pdfDoc = pdf;
                document.getElementById('pdfPageCount').textContent = pdf.numPages;
                document.getElementById('pdfControls').style.display = 'flex';
                renderPdfPage(pageNum);
            });
        };
        fileReader.readAsArrayBuffer(file);
    } else {
        document.getElementById('pdfControls').style.display = 'none';
        const reader = new FileReader();
        reader.onload = function(e) {
            const img = document.getElementById('referenceImage');
            img.onload = function() { img.style.display = 'block'; document.getElementById('refPlaceholder').style.display = 'none'; closeZoomOverlay(); };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }
}

function renderPdfPage(num) {
    pageRendering = true;
    pdfDoc.getPage(num).then(function(page) {
        const viewport = page.getViewport({scale: 2.0});
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        const renderContext = { canvasContext: ctx, viewport: viewport };
        const renderTask = page.render(renderContext);
        renderTask.promise.then(function() {
            pageRendering = false;
            const img = document.getElementById('referenceImage');
            img.src = canvas.toDataURL();
            img.style.display = 'block';
            document.getElementById('refPlaceholder').style.display = 'none';
            closeZoomOverlay();
            document.getElementById('pdfPageInput').value = num;
            if (pageNumPending !== null) { renderPdfPage(pageNumPending); pageNumPending = null; }
        });
    });
}

function changePdfPage(offset) {
    if (!pdfDoc) return;
    const newPage = pageNum + offset;
    if (newPage >= 1 && newPage <= pdfDoc.numPages) {
        pageNum = newPage;
        localStorage.setItem('lastPdfPage', pageNum);
        renderPdfPage(pageNum);
    }
}

function jumpToPdfPage() {
    const input = document.getElementById('pdfPageInput');
    let val = parseInt(input.value);
    if (!pdfDoc) return;
    if (val < 1) val = 1; if (val > pdfDoc.numPages) val = pdfDoc.numPages;
    pageNum = val;
    localStorage.setItem('lastPdfPage', pageNum);
    renderPdfPage(pageNum);
}

let isSyncingPdf = false;
function syncPdfToTask(task) {
    if (!task) return;
    const targetPage = typeof getPdfPageForTask === 'function' ? getPdfPageForTask(task) : null;
    if (!targetPage) return;

    if (!pdfDoc) {
        if (isSyncingPdf) return;
        isSyncingPdf = true;
        const pdfUrl = (window.location.protocol === 'file:' ? 'http://127.0.0.1:5003' : '') + '/boards/SHAHY.pdf';
        fetch(pdfUrl)
            .then(res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.arrayBuffer();
            })
            .then(buf => {
                const typedarray = new Uint8Array(buf);
                pdfjsLib.getDocument(typedarray).promise.then(function(pdf) {
                    pdfDoc = pdf;
                    isSyncingPdf = false;
                    const pageCountEl = document.getElementById('pdfPageCount');
                    if (pageCountEl) pageCountEl.textContent = pdf.numPages;
                    const ctrlEl = document.getElementById('pdfControls');
                    if (ctrlEl) ctrlEl.style.display = 'flex';
                    pageNum = targetPage;
                    localStorage.setItem('lastPdfPage', pageNum);
                    renderPdfPage(pageNum);
                }).catch(err => {
                    isSyncingPdf = false;
                    console.warn("PDF load error:", err);
                });
            })
            .catch(err => {
                isSyncingPdf = false;
                console.warn("Could not auto-fetch SHAHY.pdf:", err);
            });
        return;
    }

    if (pageNum !== targetPage) {
        pageNum = targetPage;
        localStorage.setItem('lastPdfPage', pageNum);
        renderPdfPage(pageNum);
    }
}

function recognizePosition() {
    if (!lastCropParams) return;
    const img = document.getElementById('referenceImage');
    const { x, y, w, h } = lastCropParams;
    const sX = img.naturalWidth / img.width; const sY = img.naturalHeight / img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w * sX; canvas.height = h * sY;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, x * sX, y * sY, w * sX, h * sY, 0, 0, canvas.width, canvas.height);
    const dataURL = canvas.toDataURL('image/jpeg'); 
    const btn = document.querySelector('.recognize-btn');
    const originalText = btn.innerText; btn.innerText = "⏳ Аналіз..."; btn.disabled = true;
    const API_BASE = window.location.protocol === 'file:' ? 'http://127.0.0.1:5003' : '';
    fetch(API_BASE + '/recognize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: dataURL }) })
    .then(r => r.json()).then(data => {
        if (data.error && !data.fen) {
            alert("Помилка розпізнання: " + data.error);
            return;
        }
        if (data.error && data.fen) {
            console.warn("AI Warning:", data.error);
            if (data.error.includes("Модель не знайдена")) {
                alert("⚠️ На сервері не завантажено ШІ-модель (.h5).\nПерезапустіть сервер у папці chess-mate-editor.");
            }
        }
        if (data.fen) {
            let cleanFen = data.fen;
            if (cleanFen.split(' ').length < 2) cleanFen += " w - - 0 1";
            try {
                editorGame.load(cleanFen);
                editorBoard.position(cleanFen.split(' ')[0]);
                savedStartFen = cleanFen.split(' ')[0];
                document.getElementById('solutionMove').value = '';
                if (typeof fixBoardNotationLatin === 'function') fixBoardNotationLatin('editorBoard');
                const pieces = data.pieces_detected != null ? data.pieces_detected : '?';
                const model = data.model ? ` (${data.model})` : '';
                alert(`✅ Позицію розпізнано${model}\nФігур на дошці: ~${pieces}\nПеревірте дошку і збережіть задачу.`);
            } catch (e) {
                alert("Розпізнано FEN, але позиція некоректна:\n" + data.fen + "\n\nВиправте вручну або виділіть дошку точніше.");
            }
        }
    })
    .catch(err => {
        alert(`Сервер розпізнавання не відповідає (${API_BASE}).\nПереконайтесь, що python3 server.py працює на порту 5003.`);
        const manual = prompt(`Введіть FEN вручну:`, "");
        if (manual) {
            editorGame.load(manual);
            editorBoard.position(manual.split(' ')[0]);
            savedStartFen = manual.split(' ')[0];
        }
    })
    .finally(() => { btn.innerText = originalText; btn.disabled = false; });
}

// === ВІДСТЕЖЕННЯ ТА ЗБЕРЕЖЕННЯ НЕЗБЕРЕЖЕНИХ ЗМІН ===
let currentTaskSnapshot = null;

function captureTaskSnapshot() {
    const titleEl = document.getElementById('taskTitle');
    if (!titleEl) return null;
    const fen = (savedStartFen && savedStartFen !== 'start') ? savedStartFen : (typeof editorBoard !== 'undefined' && editorBoard ? editorBoard.fen() : '');
    return {
        id: editingTaskId,
        title: (titleEl.value || '').trim(),
        desc: (document.getElementById('taskDesc')?.value || '').trim(),
        turn: document.getElementById('turnColor')?.value || 'w',
        solution: (document.getElementById('solutionMove')?.value || '').trim(),
        category: document.getElementById('taskCategory')?.value || 'class1',
        fen: fen
    };
}

function hasUnsavedChanges() {
    if (!currentTaskSnapshot) return false;
    const current = captureTaskSnapshot();
    if (!current) return false;
    
    return (
        current.title !== currentTaskSnapshot.title ||
        current.desc !== currentTaskSnapshot.desc ||
        current.turn !== currentTaskSnapshot.turn ||
        current.solution !== currentTaskSnapshot.solution ||
        current.category !== currentTaskSnapshot.category ||
        current.fen !== currentTaskSnapshot.fen
    );
}

function checkUnsavedChangesBeforeSwitch() {
    if (!hasUnsavedChanges()) return true;
    
    const taskName = (document.getElementById('taskTitle')?.value || '').trim() || (editingTaskId ? `№${editingTaskId}` : 'нова задача');
    
    const shouldSave = confirm(`⚠️ У вас є незбережені зміни в задачі "${taskName}"!\n\nНатисніть OK, щоб ЗБЕРЕГТИ зміни перед переходом.\nНатисніть СКАСУВАТИ (Cancel), щоб відхилити збереження або залишитися.`);
    
    if (shouldSave) {
        const saved = saveTask();
        if (saved === false) {
            return false;
        }
        return true;
    } else {
        const discard = confirm(`Ви впевнені, що хочете перейти БЕЗ ЗБЕРЕЖЕННЯ?\n\nВсі незбережені зміни в задачі "${taskName}" буде втрачено!`);
        if (discard) {
            currentTaskSnapshot = null;
            return true;
        } else {
            return false;
        }
    }
}

// Захист від випадкового закриття вкладки або оновлення сторінки з незбереженими змінами
window.addEventListener('beforeunload', (e) => {
    if (typeof hasUnsavedChanges === 'function' && hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = '';
    }
});

function clearEditor() {
    if (editingTaskId !== null && !checkUnsavedChangesBeforeSwitch()) return;
    editorGame.reset();
    editorBoard.position('start');
    savedStartFen = 'start';
    editingTaskId = null;
    localStorage.removeItem('lastEditorTaskId');
    localStorage.removeItem('lastEditorTaskIndex');
    document.getElementById('taskTitle').value = '';
    document.getElementById('taskDesc').value = '';
    document.getElementById('solutionMove').value = '';
    document.getElementById('saveBtn').innerText = '💾 Зберегти задачу';
    updateEditorNavUI(-1);
    currentTaskSnapshot = captureTaskSnapshot();
    if (typeof setEditorMode === 'function') setEditorMode('setup');
}

let editorJumpTimeout = null;

function loadTaskIntoEditor(index, force = false) {
    if (!tasks || tasks.length === 0) return;
    if (index < 0) index = 0;
    if (index >= tasks.length) index = tasks.length - 1;
    
    // Перевірка незбережених змін при перемиканні на іншу задачу
    if (!force && editingTaskId !== null) {
        let currentIdx = tasks.findIndex(t => t.id === editingTaskId);
        if (currentIdx !== -1 && currentIdx !== index) {
            if (!checkUnsavedChangesBeforeSwitch()) {
                updateEditorNavUI(currentIdx);
                return;
            }
        }
    }
    
    const t = tasks[index];
    editingTaskId = t.id;
    localStorage.setItem('lastEditorTaskId', t.id);
    localStorage.setItem('lastEditorTaskIndex', index);
    document.getElementById('taskTitle').value = (t.title && t.title !== 'undefined') ? t.title : '';
    document.getElementById('taskDesc').value = (t.desc && t.desc !== 'undefined') ? t.desc : '';
    document.getElementById('turnColor').value = t.turn;
    document.getElementById('solutionMove').value = t.solution;
    document.getElementById('taskCategory').value = t.category || 'class1';
    editorBoard.position(t.simpleFen || t.fen);
    savedStartFen = t.simpleFen || t.fen;
    document.getElementById('saveBtn').innerText = '💾 Зберегти зміни';
    updateEditorNavUI(index);
    currentTaskSnapshot = captureTaskSnapshot();
    if (typeof syncPdfToTask === 'function') {
        syncPdfToTask(t);
    }
    if (typeof setEditorMode === 'function') {
        setEditorMode('setup');
    }
}

function editorChangeTask(dir) {
    if (!tasks || tasks.length === 0) return;
    let idx = tasks.findIndex(t => t.id === editingTaskId);
    if (idx === -1) idx = 0;
    let newIdx = idx + dir;
    if (newIdx >= 0 && newIdx < tasks.length) {
        loadTaskIntoEditor(newIdx);
    }
}

function updateEditorNavUI(index) {
    const prevEl = document.getElementById('editorPrevTaskNum');
    const nextEl = document.getElementById('editorNextTaskNum');
    const jumpInput = document.getElementById('editorJumpInput');
    const totalEl = document.getElementById('editorTotalCount');
    const prevBtn = document.getElementById('editorPrevBtn');
    const nextBtn = document.getElementById('editorNextBtn');

    if (!tasks || tasks.length === 0 || index === -1) {
        if (prevEl) prevEl.textContent = '';
        if (nextEl) nextEl.textContent = '';
        if (jumpInput) jumpInput.value = '';
        if (totalEl) totalEl.textContent = 'всього: 0';
        return;
    }

    const curTask = tasks[index];
    const curTitle = curTask ? (curTask.title || String(index + 1)) : String(index + 1);

    const prevTask = index > 0 ? tasks[index - 1] : null;
    const prevTitle = prevTask ? (prevTask.title || String(index)) : '';

    const nextTask = index < tasks.length - 1 ? tasks[index + 1] : null;
    const nextTitle = nextTask ? (nextTask.title || String(index + 2)) : '';

    if (prevEl) prevEl.textContent = prevTitle;
    if (nextEl) nextEl.textContent = nextTitle;

    if (jumpInput && document.activeElement !== jumpInput) {
        jumpInput.value = curTitle;
    }

    if (totalEl) {
        totalEl.textContent = `всього: ${tasks.length}`;
    }

    if (prevBtn) {
        prevBtn.style.opacity = index > 0 ? '1' : '0.3';
        prevBtn.style.pointerEvents = index > 0 ? 'auto' : 'none';
    }
    if (nextBtn) {
        nextBtn.style.opacity = index < tasks.length - 1 ? '1' : '0.3';
        nextBtn.style.pointerEvents = index < tasks.length - 1 ? 'auto' : 'none';
    }
}

function editorAutoJump() {
    clearTimeout(editorJumpTimeout);
    editorJumpTimeout = setTimeout(() => {
        const valStr = document.getElementById("editorJumpInput").value.trim();
        if (!valStr) return;
        const val = parseInt(valStr);
        let foundIndex = tasks.findIndex(t => String(t.title) === valStr);
        if (foundIndex !== -1) {
            loadTaskIntoEditor(foundIndex);
        } else if (!isNaN(val) && val > 0 && val <= tasks.length) {
            loadTaskIntoEditor(val - 1);
        }
    }, 600);
}

function saveForTraining() {
    if (!lastCropParams) { alert("Спочатку виділіть дошку на фото!"); return; }
    
    const fen = editorBoard.fen();
    if (fen === '8/8/8/8/8/8/8/8') {
        if (!confirm("Дошка пуста! Ви впевнені, що хочете зберегти 64 пусті клітинки?")) return;
    }

    const img = document.getElementById('referenceImage');
    const { x, y, w, h } = lastCropParams;
    const sX = img.naturalWidth / img.width; 
    const sY = img.naturalHeight / img.height;
    
    const canvas = document.createElement('canvas');
    canvas.width = w * sX; canvas.height = h * sY;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, x * sX, y * sY, w * sX, h * sY, 0, 0, canvas.width, canvas.height);
    const dataURL = canvas.toDataURL('image/jpeg');

    const API_BASE = window.location.protocol === 'file:' ? 'http://127.0.0.1:5003' : '';

    fetch(API_BASE + '/train_save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataURL, fen: fen })
    })
    .then(res => res.json())
    .then(data => { alert(`✅ Успішно! Додано ${data.count} фото в базу.`); })
    .catch(err => { alert("Помилка збереження: " + err); });
}
