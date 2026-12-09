/* ==========================================
   ТРЕНАЖЕР ТА БЛІЦ-РЕЖИМ
   ========================================== */

function initTrainerBoardInstance() {
    trainerBoard = Chessboard('trainerBoard', {
        draggable: true,
        position: 'start',
        pieceTheme: pieceTheme,
        showNotation: true,
        onDragStart: onTrainerDragStart,
        onDrop: onTrainerDrop
    });
    initTrainerClickToMove();
}

function initTrainer() {
    initTrainerBoardInstance();
    
    window.addEventListener('resize', () => {
        if (trainerBoard) trainerBoard.resize();
    });
    
    // Перевірка наявності кімнати в URL
    const urlParams = new URLSearchParams(window.location.search);
    const room = urlParams.get('room');
    if (room && !(typeof IS_STATIC_HOST !== 'undefined' && IS_STATIC_HOST)) {
        currentRoom = room;
        isHost = false;
        setTimeout(() => {
            const name = prompt("Ви приєднуєтесь до кімнати! Введіть ваше ім'я:", "Гравець") || "Гравець";
            myName = name;
            initSocket();
            switchTrainerMode('blitz');
            document.getElementById('multiplayerLinkSection').style.display = 'block';
            document.getElementById('startMultiplayerBtn').style.display = 'none';
        }, 1000);
    }
}

function initTrainerClickToMove() {
    $('#trainerBoard').off('click.ctm').on('click.ctm', '.square-55d63', function() {
        if (isBoardFrozen || isOnlineGameActive) return;
        const sq = $(this).attr('data-square') || ($(this).attr('class').match(/square-([a-h][1-8])/) || [])[1];
        if (!sq) return;
        const tList = getTrainerTasks();
        const task = isBlitzMode ? blitzTasks[blitzGlobalTaskIndex] : tList[currentTaskIndex];
        if (!task) return;

        const pos = trainerBoard.position();
        const clickedPiece = pos[sq];
        const expectedTurn = trainerGame.turn();

        if (trainerSelectedSquare && trainerSelectedSquare !== sq) {
            const legalMoves = trainerGame.moves({ square: trainerSelectedSquare, verbose: true });
            const isTarget = legalMoves.some(m => m.to === sq);
            if (isTarget) {
                const fromSq = trainerSelectedSquare;
                trainerSelectedSquare = null;
                clearHighlights();
                onTrainerDrop(fromSq, sq);
                return;
            }
        }

        clearHighlights();
        if (trainerSelectedSquare === sq) {
            trainerSelectedSquare = null;
            return;
        }
        if (clickedPiece && clickedPiece[0] === expectedTurn) {
            trainerSelectedSquare = sq;
            highlightSquare(sq, 'square-selected');
            const moves = trainerGame.moves({ square: sq, verbose: true });
            moves.forEach(m => highlightSquare(m.to, 'legal-move-dot'));
        } else {
            trainerSelectedSquare = null;
        }
    });
}

function flipTrainerBoard() {
    if (trainerBoard) {
        trainerBoard.flip();
        if (typeof fixBoardNotationLatin === 'function') fixBoardNotationLatin('trainerBoard');
    }
}

function openInLichess() {
    const fen = trainerGame ? trainerGame.fen() : '';
    if (!fen) return;
    window.open('https://lichess.org/analysis/' + encodeURIComponent(fen.replace(/ /g, '_')), '_blank', 'noopener');
}

function loadCurrentTask() {
    clearTimeout(finishTimeout);
    clearTimeout(nextTaskTimeout);
    clearMateTimeouts();
    clearHighlights();
    if (typeof triggerBoardWinGlow === 'function') triggerBoardWinGlow(false);
    if (typeof startAutoNextBar === 'function') startAutoNextBar(false);
    isBoardFrozen = false;
    hintUsedInPractice = false;
    updateRewardUI();

    const ld = document.getElementById('lessonDisplay');
    if (!ld) return;

    const tList = getTrainerTasks();
    if (tList.length === 0) {
        ld.innerHTML = `<h3>В цій категорії немає задач</h3>`;
        trainerBoard.clear(); return;
    }

    if (currentTaskIndex >= tList.length) currentTaskIndex = 0;

    const t = tList[currentTaskIndex];
    localStorage.setItem('lastTaskIndex', currentTaskIndex);
    if (t && t.id) localStorage.setItem('lastTaskId', t.id);
    trainerGame = new Chess();
    if (typeof syncTrainerFromTask === 'function') {
        syncTrainerFromTask(t);
    } else {
        currentMoveStep = 0;
        let loadFen = t.simpleFen || t.fen;
        if (loadFen === 'start') { trainerBoard.start(); trainerGame.reset(); }
        else { trainerBoard.position(loadFen); try { trainerGame.load(t.fen); } catch (e) { } }
    }

    const catText = CATEGORY_NAMES[t.category || 'class1'] || '';
    const displayTitle = (t.title && t.title !== 'undefined') ? t.title : '';
    const turnText = t.turn === 'w' ? 'Білих' : 'Чорних';

    ld.innerHTML = `
        <h3>Задача ${catText} ${displayTitle}</h3>
        <div style="margin-top: 5px;">Хід: <b>${turnText}</b></div>
        <div id="taskHintBox" class="hidden-hint-box" style="display:none;">${(t.desc && t.desc !== 'undefined') ? t.desc : "Підказки немає"}</div>
    `;

    const topS = document.getElementById('statusTop'); const botS = document.getElementById('statusBottom');
    if (topS) topS.classList.remove('visible'); if (botS) botS.classList.remove('visible');
    if (t.turn === 'b') { if (topS) topS.classList.add('visible'); } else { if (botS) botS.classList.add('visible'); }

    const sm = document.getElementById('statusMessage'); if (sm) sm.textContent = '';
    const taskDisplayNum = (t && t.title && !isNaN(parseInt(t.title))) ? t.title : (currentTaskIndex + 1);
    const ctn = document.getElementById('currentTaskNum'); if (ctn) ctn.innerText = `№ ${taskDisplayNum} / ${tList.length}`;
    const ji = document.getElementById('jumpInput'); if (ji) ji.value = '';

    if (engineStatus === 'ready') {
        evaluatePosition(trainerGame.fen());
    }
    if (typeof fixBoardNotationLatin === 'function') fixBoardNotationLatin('trainerBoard');
}

function setTaskOrder(mode) {
    taskOrderMode = mode;
    const seqBtn = document.getElementById('orderSequenceBtn');
    const rndBtn = document.getElementById('orderRandomBtn');
    if (seqBtn) seqBtn.classList.toggle('active', mode === 'sequence');
    if (rndBtn) rndBtn.classList.toggle('active', mode === 'random');
    localStorage.setItem('taskOrderMode', mode);
}

function finishTask() {
    if (!hintUsedInPractice) {
        currentRewardStreak++;
    } else {
        currentRewardStreak = 0;
    }

    const tList = getTrainerTasks();
    const t = tList[currentTaskIndex];
    if (t && typeof recordTaskResult === 'function') {
        recordTaskResult(t.id, true);
    }
    updateRewardUI();
    if (currentRewardStreak >= REWARD_TARGET) {
        if (typeof IS_ADMIN_MODE !== 'undefined' && IS_ADMIN_MODE) {
            showRewardOverlay();
        }
        currentRewardStreak = 0;
        updateRewardUI();
    }

    const sm = document.getElementById('statusMessage');

    let msg = '✅ Мат! Чудова робота.';
    let isMateTask = true;

    if (t && t.category) {
        if (t.category.includes('win_queen')) { msg = '✅ Ферзя виграно! Чудова робота.'; isMateTask = false; }
        else if (t.category.includes('win_rook')) { msg = '✅ Туру виграно! Чудова робота.'; isMateTask = false; }
        else if (t.category.includes('win_bishop')) { msg = '✅ Слона виграно! Чудова робота.'; isMateTask = false; }
        else if (t.category.includes('win_knight')) { msg = '✅ Коня виграно! Чудова робота.'; isMateTask = false; }
        else if (t.category.includes('draw') || t.category.includes('stalemate')) { msg = '✅ Нічия / Пат! Чудовий порятунок.'; isMateTask = false; }
        else if (t.category.includes('how_would_you_play')) { msg = '✅ Правильний розрахунок! Чудова робота.'; isMateTask = false; }
    }

    if (sm) {
        sm.innerHTML = `${msg} <button onclick="clearTimeout(nextTaskTimeout); if(typeof startAutoNextBar==='function') startAutoNextBar(false); document.getElementById('nextBtn').click();" class="btn-mini" style="margin-left:8px; background:var(--success-color); color:white; border:none; padding:5px 12px; border-radius:8px; cursor:pointer; font-weight:700;">Далі ➡</button>`;
        sm.className = 'status-msg success';
    }
    playSound('win');
    if (typeof triggerBoardWinGlow === 'function') triggerBoardWinGlow(true);
    if (typeof launchConfetti === 'function') launchConfetti(currentRewardStreak >= 2);
    if (typeof showFloatingFeedback === 'function') {
        showFloatingFeedback(currentRewardStreak >= 2 ? `🔥 Серія x${currentRewardStreak}!` : '✨ +1 Чудово!');
    }
    if (typeof startAutoNextBar === 'function') startAutoNextBar(true);
    const hb = document.getElementById('taskHintBox'); const tb = document.getElementById('toggleHintBtn');
    if (hb) hb.style.display = 'block'; if (tb) tb.style.display = 'none';

    if (isMateTask) visualizeMate(); else visualizeWin();

    nextTaskTimeout = setTimeout(() => {
        const tList = getTrainerTasks();
        if (tList.length > 1) {
            if (taskOrderMode === 'random') {
                let r;
                do { r = Math.floor(Math.random() * tList.length); } while (r === currentTaskIndex && tList.length > 1);
                currentTaskIndex = r;
            } else {
                currentTaskIndex++;
                if (currentTaskIndex >= tList.length) currentTaskIndex = 0;
            }
            loadCurrentTask();
        }
    }, 5000);
}

// === БЛІЦ РЕЖИМ ===
function switchTrainerMode(mode) {
    document.getElementById('modePracticeBtn').classList.remove('active');
    document.getElementById('modeBlitzBtn').classList.remove('active');
    document.getElementById('modeOnlineBtn').classList.remove('active');
    
    document.getElementById('practiceModeView').style.display = 'none';
    document.getElementById('blitzSetupView').style.display = 'none';
    document.getElementById('onlineModeView').style.display = 'none';
    document.getElementById('blitzResultsView').style.display = 'none';
    document.getElementById('blitzOverlay').style.display = 'none';
    
    if (mode === 'practice') {
        const wasOnline = isOnlineGameActive;
        isBlitzMode = false;
        isOnlineGameActive = false;
        document.getElementById('modePracticeBtn').classList.add('active');
        document.getElementById('practiceModeView').style.display = 'block';
        const leaveBtn = document.getElementById('leaveOnlineBtn');
        if (leaveBtn) leaveBtn.style.display = 'none';
        if (wasOnline) initTrainerBoardInstance();
        
        // Відновити навігацію
        document.getElementById('prevBtn').style.visibility = 'visible';
        document.getElementById('nextBtn').style.visibility = 'visible';
        document.getElementById('jumpInput').style.visibility = 'visible';
        document.getElementById('currentTaskNum').style.visibility = 'visible';
        document.getElementById('visualHintBtn').style.visibility = 'visible';
        
        loadCurrentTask(); setTimeout(() => trainerBoard.resize(), 100);
    } else if (mode === 'blitz') {
        const wasOnline = isOnlineGameActive;
        isOnlineGameActive = false;
        if (wasOnline) initTrainerBoardInstance();
        document.getElementById('modeBlitzBtn').classList.add('active');
        document.getElementById('blitzSetupView').style.display = 'block';
    } else if (mode === 'online') {
        if (typeof IS_STATIC_HOST !== 'undefined' && IS_STATIC_HOST) {
            alert('Онлайн-гра 1v1 потребує підключеного бекенд-сервера. На GitHub Pages доступні всі 1110 задач у режимах «Практика» та локальний «Бліц-Турнір»!');
            switchTrainerMode('practice');
            return;
        }
        isBlitzMode = false;
        document.getElementById('modeOnlineBtn').classList.add('active');
        document.getElementById('onlineModeView').style.display = 'block';
    }
}

function updatePlayerInputs() {
    const count = document.getElementById('blitzPlayerCount').value; const container = document.getElementById('playerInputs'); container.innerHTML = '';
    for (let i = 1; i <= count; i++) { container.innerHTML += `<input type="text" id="pName${i}" placeholder="Ім'я гравця ${i}" value="Гравець ${i}" style="margin-bottom:5px; width: 100%;">`; }
}

function startBlitzGame() {
    if (tasks.length === 0) { alert("Немає задач в базі!"); return; }
    const pCount = parseInt(document.getElementById('blitzPlayerCount').value);
    blitzPlayers = [];
    for (let i = 1; i <= pCount; i++) { let name = document.getElementById('pName' + i).value.trim() || `Гравець ${i}`; blitzPlayers.push({ name: name, totalTime: 0, solved: 0 }); }
    const cat = document.getElementById('blitzCategory').value;
    const tasksPerPlayer = parseInt(document.getElementById('blitzTaskCount').value);
    const totalTasksNeeded = pCount * tasksPerPlayer;
    let filtered = tasks;
    if (cat === 'class1') {
        filtered = tasks.filter(t => !t.category || t.category === 'class1');
    } else if (cat === 'class2') {
        filtered = tasks.filter(t => t.category && (t.category.startsWith('win') || t.category.startsWith('mate2')));
    } else if (cat === 'class3') {
        filtered = tasks.filter(t => t.category && t.category.startsWith('class3'));
    } else if (cat === 'class4') {
        filtered = tasks.filter(t => t.category && t.category.startsWith('class4'));
    }
    if (filtered.length < totalTasksNeeded) { alert(`Увага! Для гри потрібно ${totalTasksNeeded} задач, а є лише ${filtered.length}.`); return; }
    blitzTasks = filtered.sort(() => 0.5 - Math.random()).slice(0, totalTasksNeeded);
    document.getElementById('blitzSetupView').style.display = 'none';
    document.getElementById('practiceModeView').style.display = 'block';
    isBlitzMode = true;
    isBoardFrozen = false;
    blitzGlobalTaskIndex = 0; blitzCurrentPlayerIndex = 0;
    document.getElementById('prevBtn').style.visibility = 'hidden'; document.getElementById('nextBtn').style.visibility = 'hidden';
    document.getElementById('jumpInput').style.visibility = 'hidden'; document.getElementById('currentTaskNum').style.visibility = 'hidden';
    document.getElementById('visualHintBtn').style.visibility = 'visible';
    trainerBoard.resize(); blitzNextTurn();
}

function blitzNextTurn() {
    if (blitzGlobalTaskIndex >= blitzTasks.length) { finishBlitzGame(); return; }
    blitzHintUsed = false;
    const player = blitzPlayers[blitzCurrentPlayerIndex];
    blitzState = 'ready_screen';
    showBlitzOverlay(player.name, "Твій хід! Натисни, коли готовий.");
}

function showBlitzOverlay(bigText, subText) { 
    const ov = document.getElementById('blitzOverlay'); 
    document.getElementById('blitzBigText').innerText = bigText; 
    document.getElementById('blitzSubText').innerText = subText; 
    document.getElementById('blitzSubText').style.display = 'block';
    document.getElementById('blitzTurnInfo').style.display = 'none';
    document.getElementById('blitzTaskDesc').style.display = 'none';
    ov.style.display = 'flex'; 
}

function blitzOverlayClick() {
    const task = blitzTasks[blitzGlobalTaskIndex];
    const ov = document.getElementById('blitzOverlay');
    if (blitzState === 'ready_screen') {
        blitzState = 'task_title';
        
        // Витягуємо чисте завдання (без "1 КЛАС:")
        let catText = CATEGORY_NAMES[task.category] || "Завдання"; 
        if (catText.includes(':')) {
            catText = catText.split(':').pop().trim();
        }
        
        document.getElementById('blitzBigText').innerText = catText; 
        document.getElementById('blitzSubText').style.display = 'none';
        
        // Показати чий хід
        const turnEl = document.getElementById('blitzTurnInfo');
        turnEl.innerText = task.turn === 'w' ? 'Хід Білих' : 'Хід Чорних';
        turnEl.className = 'blitz-turn-info ' + (task.turn === 'w' ? 'turn-w' : 'turn-b');
        turnEl.style.display = 'inline-block';
        
        // Опис задачі більше не показуємо за запитом користувача
        document.getElementById('blitzTaskDesc').style.display = 'none';
        
    } else if (blitzState === 'task_title') {
        blitzState = 'playing'; ov.style.display = 'none'; loadBlitzTaskOnBoard(task); blitzStartTime = Date.now();
    }
}

function loadBlitzTaskOnBoard(t) {
    isBoardFrozen = false;
    trainerGame = new Chess();
    if (typeof syncTrainerFromTask === 'function') syncTrainerFromTask(t);
    else {
        currentMoveStep = 0;
        let loadFen = t.simpleFen || t.fen;
        if (loadFen === 'start') { trainerBoard.start(); trainerGame.reset(); }
        else { trainerBoard.position(loadFen); try { trainerGame.load(t.fen); } catch (e) { } }
    }
    const topS = document.getElementById('statusTop'); const botS = document.getElementById('statusBottom');
    topS.classList.remove('visible'); botS.classList.remove('visible');
    if (t.turn === 'b') topS.classList.add('visible'); else botS.classList.add('visible');
    document.getElementById('lessonDisplay').innerHTML = `<h3>Загальний прогрес: ${blitzGlobalTaskIndex + 1}/${blitzTasks.length}</h3>`;
    document.getElementById('statusMessage').textContent = '';
}

function finishBlitzTask() {
    const endTime = Date.now(); const timeSpent = (endTime - blitzStartTime) / 1000;
    blitzPlayers[blitzCurrentPlayerIndex].totalTime += timeSpent;
    if (blitzHintUsed) {
        document.getElementById('statusMessage').textContent = `⚠️ Вирішено з підказкою (0 балів). Час: ${timeSpent.toFixed(1)} с`; document.getElementById('statusMessage').className = 'status-msg';
    } else {
        blitzPlayers[blitzCurrentPlayerIndex].solved += 1; document.getElementById('statusMessage').textContent = `✅ Молодець! Час: ${timeSpent.toFixed(1)} сек`; document.getElementById('statusMessage').className = 'status-msg success'; playSound('win');
    }
    setTimeout(() => {
        blitzCurrentPlayerIndex++; if (blitzCurrentPlayerIndex >= blitzPlayers.length) blitzCurrentPlayerIndex = 0;
        blitzGlobalTaskIndex++; blitzNextTurn();
    }, 2000);
}

function finishBlitzGame() {
    isBlitzMode = false;
    document.getElementById('practiceModeView').style.display = 'none'; document.getElementById('blitzResultsView').style.display = 'block';
    blitzPlayers.sort((a, b) => { if (b.solved !== a.solved) return b.solved - a.solved; return a.totalTime - b.totalTime; });
    const tbody = document.getElementById('resultsBody'); tbody.innerHTML = '';
    blitzPlayers.forEach((p, index) => {
        let rowClass = index === 0 ? 'winner-row' : ''; let medal = index === 0 ? '🥇' : (index === 1 ? '🥈' : (index === 2 ? '🥉' : ''));
        tbody.innerHTML += `<tr class="${rowClass}"><td>${medal} ${index + 1}</td><td>${p.name}</td><td>${p.totalTime.toFixed(1)} сек</td><td>${p.solved}</td></tr>`;
    });
    document.getElementById('prevBtn').style.visibility = 'visible'; document.getElementById('nextBtn').style.visibility = 'visible';
    document.getElementById('jumpInput').style.visibility = 'visible'; document.getElementById('currentTaskNum').style.visibility = 'visible';
    document.getElementById('visualHintBtn').style.visibility = 'visible';
}

function onTrainerDragStart(s, p) {
    if (isBoardFrozen) return false;
    if (tasks.length === 0 && !isBlitzMode) return false;
    const tList = getTrainerTasks();
    const t = isBlitzMode ? blitzTasks[blitzGlobalTaskIndex] : tList[currentTaskIndex];
    if (!t) return false;
    if (!isBlitzMode && ((t.turn === 'w' && p.search(/^b/) !== -1) || (t.turn === 'b' && p.search(/^w/) !== -1))) return false;
}

function onTrainerDrop(s, t) {
    clearHighlights(); clearTimeout(hintTimeout); clearMateTimeouts(); clearTimeout(finishTimeout);
    const possibleMoves = trainerGame.moves({ verbose: true });
    const isLegal = possibleMoves.some(m => m.from === s && m.to === t);
    if (!isLegal) {
        if (s === t) return;
        const pieceOnBoard = trainerBoard.position()[s];
        if (typeof explainInvalidMove === 'function') {
            const sm = document.getElementById('statusMessage');
            if (sm) { sm.textContent = explainInvalidMove(pieceOnBoard, s, t); sm.className = 'status-msg error'; }
            playSound('wrong');
        } else {
            announceInvalidMove(pieceOnBoard);
        }
        return 'snapback';
    }
    const tList = getTrainerTasks();
    const task = isBlitzMode ? blitzTasks[blitzGlobalTaskIndex] : tList[currentTaskIndex]; 
    if (!task || !task.solution) return 'snapback';

    const pieceOnSource = trainerBoard.position()[s];
    const isPromotion = (pieceOnSource === 'wP' && t[1] === '8') || (pieceOnSource === 'bP' && t[1] === '1');
    if (isPromotion && typeof showPromotionModal === 'function') {
        const promoColor = pieceOnSource[0];
        showPromotionModal(promoColor, (chosenPromo) => {
            processTrainerMoveAttempt(task, s, t, chosenPromo, true);
        });
        return 'snapback';
    }
    return processTrainerMoveAttempt(task, s, t, '', false);
}

function processTrainerMoveAttempt(task, s, t, userPromo, isPromotion) {
    const seq = task.solution.replace(/,/g, ' ').split(/\s+/).filter(m => m.length > 0);
    if (currentMoveStep >= seq.length) return 'snapback';
    
    const exp = seq[currentMoveStep]; 
    const attempt = s + t + userPromo; 
    let ok = false;
    let okByWinCapture = false;
    
    if (exp === attempt || (exp === s + t && !isPromotion)) {
        ok = true;
    } else if (typeof isWinMaterialCapture === 'function' && isWinMaterialCapture(task, s, t, userPromo)) {
        ok = true;
        okByWinCapture = true;
    }

    if (ok) {
        try { trainerGame.move({ from: s, to: t, promotion: userPromo || 'q' }); } catch (e) { }
        syncTrainerBoardFromGame();
        highlightSquare(s, 'highlight-last-move');
        highlightSquare(t, 'highlight-last-move');

        if (okByWinCapture) {
            finishTimeout = setTimeout(() => {
                if (isBlitzMode) finishBlitzTask();
                else finishTask();
            }, 1200);
            return;
        }
        const tList = getTrainerTasks();
        const piece = isBlitzMode ? (task.turn === 'w' ? 'wK' : 'bK') : (tList[currentTaskIndex].turn === 'w' ? 'wK' : 'bK');
        if ((s === 'e1' && (t === 'c1' || t === 'g1')) || (s === 'e8' && (t === 'c8' || t === 'g8'))) handleVisualCastling(trainerBoard, s, t, piece);
        currentMoveStep++;
        if (currentMoveStep < seq.length) {
            setTimeout(() => {
                const opp = seq[currentMoveStep]; const os = opp.substring(0, 2), ot = opp.substring(2, 4), op = (opp.length === 5) ? opp[4] : '';
                try { trainerGame.move({ from: os, to: ot, promotion: op || 'q' }); } catch (e) { }
                syncTrainerBoardFromGame();
                clearHighlights();
                highlightSquare(os, 'highlight-last-move');
                highlightSquare(ot, 'highlight-last-move');
                const pos = trainerBoard.position(); const p = pos[os];
                if (p === 'wK' || p === 'bK') handleVisualCastling(trainerBoard, os, ot, p);
                currentMoveStep++; 
                if (currentMoveStep >= seq.length) { 
                    if (isMultiplayer) {
                        socket.emit('solve_task', { room: currentRoom });
                    } else if (isBlitzMode) {
                        finishBlitzTask(); 
                    } else {
                        finishTask();
                    }
                }
            }, 500);
        } else {
            finishTimeout = setTimeout(() => { 
                if (isMultiplayer) {
                    socket.emit('solve_task', { room: currentRoom });
                } else if (isBlitzMode) {
                    finishBlitzTask(); 
                } else {
                    finishTask();
                }
            }, 1000);
        }
    } else {
        if (!isBlitzMode && task && typeof recordTaskResult === 'function') {
            recordTaskResult(task.id, false);
        }
        if (engineStatus === 'ready') {
            const tempGame = new Chess(trainerGame.fen());
            const move = tempGame.move({ from: s, to: t, promotion: 'q' });
            if (move) {
                stockfish.postMessage('stop');
                stockfish.postMessage('position fen ' + tempGame.fen());
                stockfish.postMessage('go depth 12');
                setTimeout(() => {
                    const sm = document.getElementById('statusMessage');
                    const isWhite = task.turn === 'w';
                    const winThreshold = 250;
                    const isStrongMove = isWhite ? (lastEval > winThreshold) : (lastEval < -winThreshold);
                    if (isStrongMove) { sm.textContent = '🤔 Непогано, але є ще кращий хід!'; sm.className = 'status-msg warning'; playSound('wrong'); } else { triggerPenalty(); }
                }, 500);
            } else { triggerPenalty(); }
        } else { triggerPenalty(); }
        return 'snapback';
    }
}

// === МЕРЕЖЕВА ЛОГІКА (MULTIPLAYER) ===
function initSocket() {
    if (typeof IS_STATIC_HOST !== 'undefined' && IS_STATIC_HOST) return;
    if (typeof io === 'undefined') return;
    if (socket) return;
    socket = io(); 

    socket.on('connect', () => {
        if (currentRoom) {
            socket.emit('join', { room: currentRoom, username: myName });
        }
        if (typeof onlineRoom !== 'undefined' && onlineRoom && typeof clientId !== 'undefined' && clientId) {
            socket.emit('reconnect_1v1', { room: onlineRoom, clientId: clientId });
        }
        if (!onlineEventsBound && typeof initOnlineChessEvents === 'function') {
            onlineEventsBound = true;
            initOnlineChessEvents();
        }
    });

    socket.on('room_update', (data) => {
        const players = Object.values(data.players);
        const countEl = document.getElementById('connectedPlayersCount');
        if (countEl) countEl.innerText = `Гравців у кімнаті: ${players.length}`;
        updateOnlineScoreboard(data.players);
        if (isHost) {
            document.getElementById('startMultiplayerBtn').style.display = players.length >= 1 ? 'block' : 'none';
        }
    });

    socket.on('game_started', (data) => {
        blitzTasks = data.tasks;
        blitzGlobalTaskIndex = 0;
        isMultiplayer = true;
        isBlitzMode = true;
        document.getElementById('multiplayerLinkSection').style.display = 'none';
        document.getElementById('onlineScoreboard').style.display = 'block';
        
        const firstTask = blitzTasks[0];
        loadBlitzTaskOnBoard(firstTask);
        showBlitzOverlay(CATEGORY_NAMES[firstTask.category] || "Початок", "Гру розпочато!");
        setTimeout(() => {
            blitzState = 'playing'; 
            document.getElementById('blitzOverlay').style.display = 'none';
            blitzStartTime = Date.now();
        }, 3000);
    });

    socket.on('task_won', (data) => {
        const sm = document.getElementById('statusMessage');
        sm.textContent = `🏆 ${data.winner} розв'язав задачу!`;
        sm.className = 'status-msg success';
        playSound('win');
        updateOnlineScoreboard(data.scores);
        
        setTimeout(() => {
            blitzGlobalTaskIndex = data.nextTask;
            if (blitzGlobalTaskIndex < blitzTasks.length) {
                const nextTask = blitzTasks[blitzGlobalTaskIndex];
                loadBlitzTaskOnBoard(nextTask);
                showBlitzOverlay(CATEGORY_NAMES[nextTask.category] || "Наступна", "Наступна задача...");
                setTimeout(() => {
                    blitzState = 'playing'; 
                    document.getElementById('blitzOverlay').style.display = 'none';
                    blitzStartTime = Date.now();
                }, 2000);
            } else {
                sm.textContent = "🏁 ГРУ ЗАКІНЧЕНО!";
                isMultiplayer = false;
            }
        }, 1500);
    });
}

function createMultiplayerRoom() {
    if (!currentRoom) {
        currentRoom = Math.random().toString(36).substring(2, 8).toUpperCase();
        isHost = true;
        const name = prompt("Введіть ваше ім'я:", "Гравець") || "Гравець";
        myName = name;
        initSocket();
        
        // Посилання тепер формується на основі поточного origin
        const link = window.location.origin + "/?room=" + currentRoom;
        document.getElementById('shareLinkInput').value = link;
        document.getElementById('multiplayerLinkSection').style.display = 'block';
        document.getElementById('startMultiplayerBtn').style.display = 'block';
    }
}

function copyShareLink() {
    const input = document.getElementById('shareLinkInput');
    input.select();
    document.execCommand('copy');
    alert("Посилання скопійовано!");
}

function startMultiplayerGame() {
    const category = document.getElementById('blitzCategory').value;
    
    let tList = tasks;
    if (category === 'class1') {
        tList = tasks.filter(t => !t.category || t.category === 'class1');
    } else if (category === 'class2') {
        tList = tasks.filter(t => t.category && (t.category.startsWith('win') || t.category.startsWith('mate2')));
    }
    
    if (tList.length === 0) { alert("Немає задач у цій категорії!"); return; }
    
    // Перемішуємо та беремо 10 (або іншу кількість, якщо потрібно)
    const taskCount = parseInt(document.getElementById('blitzTaskCount').value) || 10;
    const gameTasks = tList.sort(() => 0.5 - Math.random()).slice(0, taskCount);
    
    socket.emit('start_game', { room: currentRoom, tasks: gameTasks });
}

function updateOnlineScoreboard(players) {
    const list = document.getElementById('onlineScoresList');
    list.innerHTML = Object.values(players)
        .sort((a, b) => b.score - a.score)
        .map(p => `<div style="display:flex; justify-content:space-between; margin-bottom:5px;"><span>${p.name}</span><b>${p.score}</b></div>`)
        .join('');
}
