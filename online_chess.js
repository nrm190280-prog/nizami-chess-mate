/* ==========================================
   ОНЛАЙН ШАХИ 1v1 (online_chess.js)
   ========================================== */

let onlineMyColor = 'w';
let isOnlineGameActive = false;
let onlineRoom = null;
let preferredColor = 'random';

// Відновлення
let clientId = localStorage.getItem('chessClientId');
if (!clientId) {
    clientId = Math.random().toString(36).substring(2, 15);
    localStorage.setItem('chessClientId', clientId);
}

let onlineOpponentName = "Опонент";

window.addEventListener('load', () => {
    const savedName = localStorage.getItem('chessPlayerName');
    if (savedName) {
        const nameInput = document.getElementById('onlinePlayerName');
        if (nameInput) nameInput.value = savedName;
    }
});

function selectOnlineColor(color) {
    preferredColor = color;
    document.querySelectorAll('#onlineSetup .btn-secondary').forEach(btn => btn.classList.remove('active'));
    if (color === 'w') document.getElementById('colorWhiteBtn').classList.add('active');
    else if (color === 'b') document.getElementById('colorBlackBtn').classList.add('active');
    else document.getElementById('colorRandomBtn').classList.add('active');
}

function createOnlineChessGame() {
    const nameInput = document.getElementById('onlinePlayerName');
    let myName = nameInput ? nameInput.value.trim() : "Гравець";
    if (!myName) myName = "Гравець";
    localStorage.setItem('chessPlayerName', myName);

    onlineRoom = Math.random().toString(36).substring(2, 8).toUpperCase();
    initSocket();
    
    socket.emit('create_chess_1v1', {
        room: onlineRoom,
        color: preferredColor,
        clientId: clientId,
        playerName: myName
    });
    localStorage.setItem('activeChessRoom', onlineRoom);
    
    const link = window.location.origin + "/?room1v1=" + onlineRoom;
    document.getElementById('onlineShareLink').value = link;
    document.getElementById('onlineSetup').style.display = 'none';
    document.getElementById('onlineInviteSection').style.display = 'block';
}

function copyOnlineLink() {
    const input = document.getElementById('onlineShareLink');
    input.select();
    document.execCommand('copy');
    alert("Посилання для друга скопійовано!");
}

function cancelOnlineGame() {
    document.getElementById('onlineSetup').style.display = 'block';
    document.getElementById('onlineInviteSection').style.display = 'none';
    if (onlineRoom) {
        socket.emit('leave_chess_1v1', {room: onlineRoom});
    }
    isOnlineGameActive = false;
    onlineRoom = null;
    localStorage.removeItem('activeChessRoom');
}

function leaveOnlineGame() {
    if (confirm("Ви дійсно хочете покинути цю гру? Вона буде закрита для обох гравців.")) {
        cancelOnlineGame();
        location.reload();
    }
}

function initOnlineChessEvents() {
    if (!socket) return;

    socket.on('chess_1v1_created', (data) => {
        onlineMyColor = data.myColor;
        onlineRoom = data.room;
        console.log("Room created, I am:", onlineMyColor);
    });

    socket.on('chess_1v1_joined', (data) => {
        onlineMyColor = data.myColor;
        onlineRoom = data.room;
        onlineOpponentName = data.hostName || "Опонент";
        startOnlineGame(data.fen);
    });

    socket.on('player_joined_1v1', (data) => {
        onlineOpponentName = data.guestName || "Опонент";
        startOnlineGame('start');
    });

    socket.on('opponent_move_1v1', (data) => {
        trainerGame.move(data.move);
        trainerBoard.position(data.fen);
        updateStatusIndicators();
        playSound('correct');
    });

    socket.on('player_disconnected_1v1', () => {
        const statusMsg = document.getElementById('statusMessage');
        statusMsg.textContent = "Опонент офлайн. Очікуємо...";
        statusMsg.style.color = "var(--warning-color)";
        statusMsg.style.textShadow = "0 0 10px rgba(245, 158, 11, 0.3)";
    });

    socket.on('player_reconnected_1v1', () => {
        const statusMsg = document.getElementById('statusMessage');
        statusMsg.textContent = "Опонент повернувся!";
        statusMsg.style.color = "var(--success-color)";
        setTimeout(updateStatusIndicators, 2000);
    });

    socket.on('player_left_1v1', () => {
        alert("Опонент покинув гру.");
        localStorage.removeItem('activeChessRoom');
        location.reload();
    });

    socket.on('chess_1v1_reconnected', (data) => {
        onlineRoom = data.room;
        onlineMyColor = data.myColor;
        switchTrainerMode('online');
        startOnlineGame(data.fen);
        console.log("Успішно відновлено з'єднання з", onlineRoom);
    });
}

function startOnlineGame(fen) {
    isOnlineGameActive = true;
    isBlitzMode = false;
    
    document.getElementById('onlineModeView').style.display = 'none';
    document.getElementById('practiceModeView').style.display = 'block';
    
    trainerGame = new Chess();
    if (fen && fen !== 'start') trainerGame.load(fen);
    
    trainerBoard = Chessboard('trainerBoard', {
        draggable: true,
        position: fen || 'start',
        orientation: onlineMyColor === 'w' ? 'white' : 'black',
        pieceTheme: pieceTheme,
        onDragStart: onOnlineDragStart,
        onDrop: onOnlineDrop
    });

    const myName = localStorage.getItem('chessPlayerName') || "Ви";
    document.getElementById('lessonDisplay').innerHTML = `<h3>${myName} (Ви: ${onlineMyColor === 'w' ? 'Білі' : 'Чорні'})<br><span style="font-size: 0.8em; color: var(--text-secondary)">vs ${onlineOpponentName}</span></h3>`;
    document.getElementById('statusMessage').textContent = "Гру розпочато!";
    
    // Приховуємо непотрібні елементи тренажера
    document.getElementById('prevBtn').style.visibility = 'hidden';
    document.getElementById('nextBtn').style.visibility = 'hidden';
    document.getElementById('jumpInput').style.visibility = 'hidden';
    document.getElementById('currentTaskNum').style.visibility = 'hidden';
    document.getElementById('visualHintBtn').style.visibility = 'hidden';
    
    const leaveBtn = document.getElementById('leaveOnlineBtn');
    if (leaveBtn) leaveBtn.style.display = 'block';
    
    updateStatusIndicators();
}

function onOnlineDragStart(source, piece) {
    if (!isOnlineGameActive) return false;
    
    // Можна ходити тільки своїми фігурами
    if ((onlineMyColor === 'w' && piece.search(/^b/) !== -1) ||
        (onlineMyColor === 'b' && piece.search(/^w/) !== -1)) {
        return false;
    }

    // Можна ходити тільки у свій хід
    if (trainerGame.turn() !== onlineMyColor) {
        return false;
    }

    if (trainerGame.game_over()) return false;
}

function onOnlineDrop(source, target) {
    const move = trainerGame.move({
        from: source,
        to: target,
        promotion: 'q' // завжди ферзь для спрощення, можна додати модалку пізніше
    });

    if (move === null) return 'snapback';

    const fen = trainerGame.fen();
    trainerBoard.position(fen);
    updateStatusIndicators();
    playSound('correct');

    // Відправляємо хід на сервер
    socket.emit('move_1v1', {
        room: onlineRoom,
        move: move,
        fen: fen
    });
    
    checkOnlineGameOver();
}

function updateStatusIndicators() {
    const turn = trainerGame.turn();
    const topS = document.getElementById('statusTop');
    const botS = document.getElementById('statusBottom');
    if (!topS || !botS) return;
    
    topS.classList.remove('visible');
    botS.classList.remove('visible');
    
    if (onlineMyColor === 'w') {
        topS.textContent = '▼ Хід Чорних ▼';
        botS.textContent = '▲ Хід Білих ▲';
        if (turn === 'w') botS.classList.add('visible'); else topS.classList.add('visible');
    } else {
        topS.textContent = '▼ Хід Білих ▼';
        botS.textContent = '▲ Хід Чорних ▲';
        if (turn === 'b') botS.classList.add('visible'); else topS.classList.add('visible');
    }
}

function checkOnlineGameOver() {
    if (trainerGame.in_checkmate()) {
        const winnerColor = trainerGame.turn() === 'w' ? 'b' : 'w';
        const winnerText = winnerColor === 'w' ? 'Білі' : 'Чорні';
        const myName = localStorage.getItem('chessPlayerName') || "Гравець";
        const winnerName = winnerColor === onlineMyColor ? myName : onlineOpponentName;
        
        alert("Мат! Переміг: " + winnerName);
        socket.emit('game_over_1v1', { room: onlineRoom, result: `Мат (${winnerName})` });
        localStorage.removeItem('activeChessRoom');
    } else if (trainerGame.in_draw()) {
        alert("Нічия!");
        socket.emit('game_over_1v1', { room: onlineRoom, result: "Нічия" });
        localStorage.removeItem('activeChessRoom');
    }
}

// Перевірка URL при завантаженні для приєднання до 1v1
window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const room1v1 = urlParams.get('room1v1');
    const savedRoom = localStorage.getItem('activeChessRoom');

    if (room1v1) {
        onlineRoom = room1v1;
        setTimeout(() => {
            let myName = localStorage.getItem('chessPlayerName');
            if (!myName) {
                myName = prompt("Введіть ваше ім'я для приєднання:", "Гравець") || "Гравець";
                localStorage.setItem('chessPlayerName', myName);
            }
            
            initSocket();
            socket.emit('join_chess_1v1', { room: onlineRoom, clientId: clientId, playerName: myName });
            localStorage.setItem('activeChessRoom', onlineRoom);
            
            switchTrainerMode('online');
            
            // Ховаємо інтерфейс створення та текст запрошення
            const setupEl = document.getElementById('onlineSetup');
            const inviteTextEl = document.getElementById('onlineInviteText');
            const inviteBoxEl = document.getElementById('onlineInviteBox');
            const inviteSectionEl = document.getElementById('onlineInviteSection');
            const waitingStatusEl = document.getElementById('waitingStatus');
            
            if (setupEl) setupEl.style.display = 'none';
            if (inviteTextEl) inviteTextEl.style.display = 'none';
            if (inviteBoxEl) inviteBoxEl.style.display = 'none';
            
            if (inviteSectionEl) inviteSectionEl.style.display = 'block';
            if (waitingStatusEl) waitingStatusEl.innerText = "⏳ Приєднуємось до гри...";
            
            socket.on('error', (err) => {
                alert("Помилка: " + err.message);
                localStorage.removeItem('activeChessRoom');
                window.location.href = window.location.origin;
            });
        }, 1200);
    } else if (savedRoom) {
        // Спроба відновити з'єднання при завантаженні сторінки
        setTimeout(() => {
            initSocket();
            // Подія chess_1v1_reconnected тепер слухається глобально в initOnlineChessEvents
            socket.emit('reconnect_1v1', { room: savedRoom, clientId: clientId });
            
            socket.on('error', (err) => {
                console.log("Не вдалося відновити кімнату:", err.message);
                localStorage.removeItem('activeChessRoom');
            });
        }, 1000);
    }
});

function loadStats() {
    const tbody = document.getElementById('statsHistoryBody');
    if (typeof IS_STATIC_HOST !== 'undefined' && IS_STATIC_HOST) {
        if (tbody) tbody.innerHTML = '<tr><td colspan="4" style="padding: 20px; color: var(--text-secondary);">Онлайн-історія доступна лише при запуску із сервером. Ваш особистий прогрес відображається вище ↑</td></tr>';
        return;
    }
    fetch('./api/history')
        .then(res => { if (!res.ok) throw new Error('offline'); return res.json(); })
        .then(data => {
            if (!tbody) return;
            tbody.innerHTML = '';
            
            if (data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" style="padding: 20px;">Історія пуста. Зіграйте свою першу гру!</td></tr>';
                return;
            }
            
            // Відображаємо нові зверху
            data.reverse().forEach(game => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td style="padding: 10px; border-bottom: 1px solid var(--border-color);">${game.date || '-'}</td>
                    <td style="padding: 10px; border-bottom: 1px solid var(--border-color);">${game.white}</td>
                    <td style="padding: 10px; border-bottom: 1px solid var(--border-color);">${game.black}</td>
                    <td style="padding: 10px; border-bottom: 1px solid var(--border-color); font-weight: bold; color: ${game.result.includes('Нічия') ? 'var(--warning-color)' : 'var(--success-color)'};">${game.result}</td>
                `;
                tbody.appendChild(tr);
            });
        })
        .catch(() => {
            if (tbody) tbody.innerHTML = '<tr><td colspan="4" style="padding: 20px; color: var(--text-secondary);">Онлайн-сервер не підключено. Особиста статистика зберігається локально у вашому браузері.</td></tr>';
        });
}
