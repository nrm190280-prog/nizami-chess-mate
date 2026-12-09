/* ==========================================
   ОНЛАЙН ШАХИ 1v1 ЧЕРЕЗ MQTT OVER WSS (online_chess.js)
   100% працює на 4G/5G, Wi-Fi, iPhone, Android, ПК та GitHub Pages!
   ========================================== */

let onlineMyColor = 'w';
let isOnlineGameActive = false;
let onlineRoom = null;
let preferredColor = 'w';
let onlineOpponentName = 'Опонент';
let onlineSelectedSquare = null;

let mqttClient = null;
let mqttIsHost = false;
let mqttTopic = null;
let hostAnnounceTimer = null;

// Унікальний ID на кожну вкладку (щоб працювало навіть у двох вкладках одного браузера!)
const myOnlineClientId = 'p_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36);

const PUBLIC_APP_URL = 'https://nrm190280-prog.github.io/nizami-chess-mate/';
const MQTT_BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
];

function getShareableBaseUrl() {
    const host = window.location.hostname;
    if (!host || host === 'localhost' || host === '127.0.0.1' || window.location.protocol === 'file:') {
        return PUBLIC_APP_URL;
    }
    return window.location.origin + window.location.pathname;
}

function getMyOnlineName() {
    const inp = document.getElementById('onlinePlayerName');
    let name = inp ? inp.value.trim() : '';
    if (!name) name = localStorage.getItem('chessPlayerName') || 'Гравець';
    localStorage.setItem('chessPlayerName', name);
    return name;
}

function selectOnlineColor(color) {
    preferredColor = color;
    document.querySelectorAll('#onlineSetup .btn-secondary').forEach(btn => btn.classList.remove('active'));
    if (color === 'w') document.getElementById('colorWhiteBtn')?.classList.add('active');
    else if (color === 'b') document.getElementById('colorBlackBtn')?.classList.add('active');
    else document.getElementById('colorRandomBtn')?.classList.add('active');
}

function destroyOnlineTransport() {
    if (hostAnnounceTimer) { clearInterval(hostAnnounceTimer); hostAnnounceTimer = null; }
    try { if (mqttClient) mqttClient.end(true); } catch (e) {}
    mqttClient = null;
    mqttTopic = null;
}

function connectMqttBroker(roomId, onConnected, brokerIdx = 0) {
    if (typeof mqtt === 'undefined') {
        alert('Бібліотека онлайн-з’єднання не завантажена. Оновіть сторінку.');
        return;
    }
    destroyOnlineTransport();
    mqttTopic = `nizami-chess/v1/${roomId}`;
    const url = MQTT_BROKERS[brokerIdx] || MQTT_BROKERS[0];

    const client = mqtt.connect(url, {
        clientId: 'nizami_' + Math.random().toString(36).substring(2, 10),
        clean: true,
        connectTimeout: 6000,
        reconnectPeriod: 2500
    });
    mqttClient = client;

    let connectedOnce = false;
    const fallbackTimer = setTimeout(() => {
        if (!connectedOnce && brokerIdx + 1 < MQTT_BROKERS.length) {
            connectMqttBroker(roomId, onConnected, brokerIdx + 1);
        }
    }, 5500);

    client.on('connect', () => {
        connectedOnce = true;
        clearTimeout(fallbackTimer);
        client.subscribe(mqttTopic, { qos: 1 }, (err) => {
            if (!err && typeof onConnected === 'function') onConnected(client);
        });
    });

    client.on('message', (topic, payload) => {
        if (topic !== mqttTopic) return;
        let msg = null;
        try { msg = JSON.parse(payload.toString()); } catch (e) { return; }
        if (!msg || msg.sender === myOnlineClientId) return;
        handleOnlineMessage(msg);
    });
}

function publishOnlineMsg(obj, retain = false) {
    if (!mqttClient || !mqttTopic) return;
    const payload = JSON.stringify({ ...obj, sender: myOnlineClientId, ts: Date.now() });
    mqttClient.publish(mqttTopic, payload, { qos: 1, retain: retain });
}

function handleOnlineMessage(msg) {
    if (msg.type === 'room_info' && !mqttIsHost && !isOnlineGameActive) {
        onlineOpponentName = msg.hostName || 'Опонент';
        onlineMyColor = msg.hostColor === 'w' ? 'b' : 'w';
        publishOnlineMsg({ type: 'join', guestName: getMyOnlineName() }, false);
        startOnlineGame('start');
    } else if (msg.type === 'join' && mqttIsHost) {
        onlineOpponentName = msg.guestName || 'Опонент';
        if (!isOnlineGameActive) {
            // Confirm start to guest too in case retained wasn't seen yet
            publishOnlineMsg({ type: 'start', hostName: getMyOnlineName(), guestColor: onlineMyColor === 'w' ? 'b' : 'w' }, false);
            startOnlineGame('start');
        }
    } else if (msg.type === 'start' && !mqttIsHost && !isOnlineGameActive) {
        onlineOpponentName = msg.hostName || 'Опонент';
        onlineMyColor = msg.guestColor || 'b';
        startOnlineGame('start');
    } else if (msg.type === 'move') {
        if (!isOnlineGameActive) return;
        const mv = trainerGame.move(msg.move);
        if (mv) {
            trainerBoard.position(trainerGame.fen());
            clearHighlights();
            highlightSquare(mv.from, 'highlight-last-move');
            highlightSquare(mv.to, 'highlight-last-move');
            updateStatusIndicators();
            playSound('correct');
            checkOnlineGameOver();
        }
    } else if (msg.type === 'rematch') {
        onlineMyColor = onlineMyColor === 'w' ? 'b' : 'w';
        startOnlineGame('start');
        if (typeof showFloatingFeedback === 'function') showFloatingFeedback('🔄 Реванш!');
    } else if (msg.type === 'leave') {
        isOnlineGameActive = false;
        const sm = document.getElementById('statusMessage');
        if (sm) {
            sm.textContent = `🚪 ${onlineOpponentName} покинув(ла) гру.`;
            sm.className = 'status-msg error';
        }
        const rematchBtn = document.getElementById('rematchOnlineBtn');
        if (rematchBtn) rematchBtn.style.display = 'none';
    }
}

function createOnlineChessGame() {
    const myName = getMyOnlineName();
    mqttIsHost = true;

    const shortCode = Math.random().toString(36).substring(2, 8);
    onlineRoom = 'nizami-' + shortCode;

    if (preferredColor === 'random') {
        onlineMyColor = Math.random() < 0.5 ? 'w' : 'b';
    } else {
        onlineMyColor = preferredColor;
    }

    const baseUrl = getShareableBaseUrl();
    const link = `${baseUrl}?p2p=${encodeURIComponent(onlineRoom)}`;
    document.getElementById('onlineShareLink').value = link;
    document.getElementById('onlineSetup').style.display = 'none';
    document.getElementById('onlineInviteSection').style.display = 'block';

    const inviteText = document.getElementById('onlineInviteText');
    const inviteBox = document.getElementById('onlineInviteBox');
    const waitingEl = document.getElementById('waitingStatus');
    const retryBtn = document.getElementById('retryJoinBtn');
    const keepHint = document.getElementById('onlineKeepOpenHint');
    if (inviteText) inviteText.textContent = 'Поділіться цим посиланням з другом:';
    if (inviteBox) inviteBox.style.display = 'flex';
    if (retryBtn) retryBtn.style.display = 'none';
    if (keepHint) keepHint.textContent = '⚠️ Не закривайте цю сторінку — щойно друг перейде за посиланням, гра почнеться автоматично!';
    if (waitingEl) waitingEl.textContent = '⏳ Підключаємося до сервера кімнат...';

    connectMqttBroker(onlineRoom, () => {
        const announce = () => {
            if (!isOnlineGameActive && mqttClient && mqttTopic) {
                publishOnlineMsg({ type: 'room_info', hostName: myName, hostColor: onlineMyColor }, true);
            }
        };
        announce();
        if (hostAnnounceTimer) clearInterval(hostAnnounceTimer);
        hostAnnounceTimer = setInterval(announce, 2500);
        if (waitingEl) waitingEl.textContent = '✅ Кімната готова! Надішліть посилання другу — очікуємо приєднання...';
    });
}

function retryP2PJoin() {
    if (onlineRoom) joinP2PRoom(onlineRoom);
}

function joinP2PRoom(roomId) {
    mqttIsHost = false;
    onlineRoom = roomId;

    let savedName = localStorage.getItem('chessPlayerName') || '';
    if (!savedName) {
        savedName = (prompt("Ви приєднуєтесь до онлайн-партії! Введіть ваше ім'я:", 'Гравець') || 'Гравець').trim();
        localStorage.setItem('chessPlayerName', savedName);
    }
    const nameInput = document.getElementById('onlinePlayerName');
    if (nameInput) nameInput.value = savedName;

    showTab('trainer');
    switchTrainerMode('online');
    document.getElementById('onlineSetup').style.display = 'none';
    document.getElementById('onlineInviteSection').style.display = 'block';
    const inviteText = document.getElementById('onlineInviteText');
    const inviteBox = document.getElementById('onlineInviteBox');
    const waitingEl = document.getElementById('waitingStatus');
    const retryBtn = document.getElementById('retryJoinBtn');
    const keepHint = document.getElementById('onlineKeepOpenHint');
    if (inviteText) inviteText.textContent = '🔗 Підключення до партії друга...';
    if (inviteBox) inviteBox.style.display = 'none';
    if (retryBtn) retryBtn.style.display = 'none';
    if (keepHint) keepHint.textContent = 'Працює на будь-якому Wi-Fi та 4G/5G.';
    if (waitingEl) waitingEl.textContent = '⏳ Входимо в кімнату...';

    connectMqttBroker(roomId, () => {
        if (waitingEl) waitingEl.textContent = '⏳ Очікуємо відповідь друга...';
        publishOnlineMsg({ type: 'join', guestName: savedName }, false);
        setTimeout(() => {
            if (!isOnlineGameActive && retryBtn) {
                retryBtn.style.display = 'block';
            }
        }, 6000);
    });
}

function copyOnlineLink() {
    const input = document.getElementById('onlineShareLink');
    const url = input ? input.value : '';
    if (!url) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url)
            .then(() => {
                if (typeof showFloatingFeedback === 'function') showFloatingFeedback('📋 Скопійовано!');
                else alert('Посилання скопійовано! Надішліть його другу в месенджер.');
            })
            .catch(() => { input.select(); document.execCommand('copy'); alert('Посилання скопійовано!'); });
    } else {
        input.select();
        document.execCommand('copy');
        alert('Посилання скопійовано!');
    }
}

function shareOnlineLink() {
    const url = document.getElementById('onlineShareLink')?.value || '';
    if (!url) return;
    if (navigator.share) {
        navigator.share({
            title: 'NIZAMI CHESS MATE — Зіграємо в шахи!',
            text: 'Приєднуйся до нашої онлайн-партії в шахи ♛',
            url: url
        }).catch(() => {});
    } else {
        copyOnlineLink();
    }
}

function cancelOnlineGame() {
    if (mqttClient && mqttTopic) {
        try {
            publishOnlineMsg({ type: 'leave' }, false);
            if (mqttIsHost) mqttClient.publish(mqttTopic, '', { qos: 0, retain: true });
        } catch (e) {}
    }
    destroyOnlineTransport();
    isOnlineGameActive = false;
    onlineRoom = null;
    onlineSelectedSquare = null;

    document.getElementById('onlineSetup').style.display = 'block';
    document.getElementById('onlineInviteSection').style.display = 'none';
    const leaveBtn = document.getElementById('leaveOnlineBtn');
    const rematchBtn = document.getElementById('rematchOnlineBtn');
    if (leaveBtn) leaveBtn.style.display = 'none';
    if (rematchBtn) rematchBtn.style.display = 'none';

    if (window.location.search.includes('p2p=')) {
        window.history.replaceState({}, document.title, window.location.pathname);
    }
}

function leaveOnlineGame() {
    if (confirm('Покинути онлайн-партію та повернутися до тренажера?')) {
        cancelOnlineGame();
        switchTrainerMode('practice');
    }
}

function requestOnlineRematch() {
    if (!mqttClient || !mqttTopic) {
        alert('З’єднання закрито. Створіть нову гру!');
        return;
    }
    onlineMyColor = onlineMyColor === 'w' ? 'b' : 'w';
    publishOnlineMsg({ type: 'rematch' }, false);
    startOnlineGame('start');
    if (typeof showFloatingFeedback === 'function') showFloatingFeedback('🔄 Реванш!');
}

function startOnlineGame(fen) {
    if (hostAnnounceTimer) { clearInterval(hostAnnounceTimer); hostAnnounceTimer = null; }
    isOnlineGameActive = true;
    isBlitzMode = false;
    onlineSelectedSquare = null;
    clearHighlights();

    document.getElementById('onlineModeView').style.display = 'none';
    document.getElementById('practiceModeView').style.display = 'block';

    trainerGame = new Chess();
    if (fen && fen !== 'start') trainerGame.load(fen);

    trainerBoard = Chessboard('trainerBoard', {
        draggable: true,
        position: fen || 'start',
        orientation: onlineMyColor === 'w' ? 'white' : 'black',
        pieceTheme: pieceTheme,
        showNotation: true,
        onDragStart: onOnlineDragStart,
        onDrop: onOnlineDrop
    });
    initOnlineClickToMove();
    if (typeof fixBoardNotationLatin === 'function') fixBoardNotationLatin('trainerBoard');

    const myName = getMyOnlineName();
    document.getElementById('lessonDisplay').innerHTML = `
        <h3>♛ ${myName} (${onlineMyColor === 'w' ? '⚪ Білі' : '⚫ Чорні'})</h3>
        <div style="margin-top: 6px; font-size: 0.92em; color: var(--text-secondary);">Суперник: <b>${onlineOpponentName}</b></div>
    `;
    const sm = document.getElementById('statusMessage');
    if (sm) { sm.textContent = 'Партію розпочато! Удачі!'; sm.className = 'status-msg success'; }

    document.getElementById('prevBtn').style.visibility = 'hidden';
    document.getElementById('nextBtn').style.visibility = 'hidden';
    document.getElementById('jumpInput').style.visibility = 'hidden';
    document.getElementById('currentTaskNum').style.visibility = 'hidden';
    document.getElementById('visualHintBtn').style.visibility = 'hidden';

    const leaveBtn = document.getElementById('leaveOnlineBtn');
    const rematchBtn = document.getElementById('rematchOnlineBtn');
    if (leaveBtn) leaveBtn.style.display = 'block';
    if (rematchBtn) rematchBtn.style.display = 'none';

    updateStatusIndicators();
    if (typeof resetHudTimer === 'function') resetHudTimer();
    playSound('welcome');
    setTimeout(() => { if (trainerBoard) trainerBoard.resize(); }, 120);
}

function initOnlineClickToMove() {
    $('#trainerBoard').off('click.ctm').on('click.ctm', '.square-55d63', function() {
        if (!isOnlineGameActive || trainerGame.game_over()) return;
        if (trainerGame.turn() !== onlineMyColor) return;

        const sq = $(this).attr('data-square') || ($(this).attr('class').match(/square-([a-h][1-8])/) || [])[1];
        if (!sq) return;

        const pos = trainerBoard.position();
        const clickedPiece = pos[sq];

        if (onlineSelectedSquare && onlineSelectedSquare !== sq) {
            const legalMoves = trainerGame.moves({ square: onlineSelectedSquare, verbose: true });
            if (legalMoves.some(m => m.to === sq)) {
                const fromSq = onlineSelectedSquare;
                onlineSelectedSquare = null;
                clearHighlights();
                onOnlineDrop(fromSq, sq);
                return;
            }
        }

        clearHighlights();
        if (onlineSelectedSquare === sq) {
            onlineSelectedSquare = null;
            return;
        }
        if (clickedPiece && clickedPiece[0] === onlineMyColor) {
            onlineSelectedSquare = sq;
            highlightSquare(sq, 'square-selected');
            const moves = trainerGame.moves({ square: sq, verbose: true });
            moves.forEach(m => highlightSquare(m.to, 'legal-move-dot'));
        } else {
            onlineSelectedSquare = null;
        }
    });
}

function onOnlineDragStart(source, piece) {
    if (!isOnlineGameActive) return false;
    if ((onlineMyColor === 'w' && piece.search(/^b/) !== -1) ||
        (onlineMyColor === 'b' && piece.search(/^w/) !== -1)) {
        return false;
    }
    if (trainerGame.turn() !== onlineMyColor) return false;
    if (trainerGame.game_over()) return false;
}

function executeOnlineMove(source, target, promotion) {
    const move = trainerGame.move({ from: source, to: target, promotion: promotion || 'q' });
    if (move === null) return 'snapback';

    trainerBoard.position(trainerGame.fen());
    clearHighlights();
    highlightSquare(move.from, 'highlight-last-move');
    highlightSquare(move.to, 'highlight-last-move');
    updateStatusIndicators();
    playSound('correct');

    publishOnlineMsg({
        type: 'move',
        move: { from: move.from, to: move.to, promotion: move.promotion }
    }, false);
    checkOnlineGameOver();
}

function onOnlineDrop(source, target) {
    if (!isOnlineGameActive || trainerGame.turn() !== onlineMyColor) return 'snapback';
    const piece = trainerBoard.position()[source];
    const isPromotion = (piece === 'wP' && target[1] === '8') || (piece === 'bP' && target[1] === '1');
    const legal = trainerGame.moves({ square: source, verbose: true }).some(m => m.to === target);
    if (!legal) return 'snapback';

    if (isPromotion && typeof showPromotionModal === 'function') {
        showPromotionModal(onlineMyColor, (promo) => {
            executeOnlineMove(source, target, promo);
        });
        return 'snapback';
    }
    return executeOnlineMove(source, target, 'q');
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
    if (typeof updateTurnHud === 'function') updateTurnHud();
}

function saveLocalOnlineMatch(white, black, result) {
    try {
        const list = JSON.parse(localStorage.getItem('chessOnlineHistory') || '[]');
        const now = new Date();
        const dateStr = now.toLocaleDateString('uk-UA') + ' ' + now.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
        list.push({ date: dateStr, white, black, result });
        localStorage.setItem('chessOnlineHistory', JSON.stringify(list.slice(-50)));
    } catch (e) {}
}

function checkOnlineGameOver() {
    const sm = document.getElementById('statusMessage');
    const rematchBtn = document.getElementById('rematchOnlineBtn');
    const myName = getMyOnlineName();
    const whiteName = onlineMyColor === 'w' ? myName : onlineOpponentName;
    const blackName = onlineMyColor === 'b' ? myName : onlineOpponentName;

    if (trainerGame.in_checkmate()) {
        const winnerColor = trainerGame.turn() === 'w' ? 'b' : 'w';
        const winnerName = winnerColor === onlineMyColor ? myName : onlineOpponentName;
        const iWon = winnerColor === onlineMyColor;
        if (sm) {
            sm.textContent = iWon ? `🏆 Мат! Ви перемогли!` : `♔ Мат! Переміг(ла) ${winnerName}`;
            sm.className = iWon ? 'status-msg success' : 'status-msg error';
        }
        if (iWon && typeof launchConfetti === 'function') launchConfetti(true);
        playSound(iWon ? 'win' : 'wrong');
        saveLocalOnlineMatch(whiteName, blackName, `Мат (${winnerName})`);
        if (rematchBtn) rematchBtn.style.display = 'block';
    } else if (trainerGame.in_draw() || trainerGame.in_stalemate() || trainerGame.in_threefold_repetition()) {
        if (sm) { sm.textContent = '🤝 Нічия!'; sm.className = 'status-msg'; }
        saveLocalOnlineMatch(whiteName, blackName, 'Нічия');
        if (rematchBtn) rematchBtn.style.display = 'block';
    } else if (trainerGame.in_check()) {
        if (sm) { sm.textContent = '⚠️ Шах!'; sm.className = 'status-msg error'; }
    } else {
        const myTurn = trainerGame.turn() === onlineMyColor;
        if (sm) {
            sm.textContent = myTurn ? 'Ваш хід' : `Хід суперника (${onlineOpponentName})...`;
            sm.className = 'status-msg';
        }
    }
}

window.addEventListener('load', () => {
    const savedName = localStorage.getItem('chessPlayerName');
    if (savedName) {
        const nameInput = document.getElementById('onlinePlayerName');
        if (nameInput) nameInput.value = savedName;
    }
    const urlParams = new URLSearchParams(window.location.search);
    const p2pRoom = urlParams.get('p2p');
    if (p2pRoom) {
        setTimeout(() => joinP2PRoom(p2pRoom), 400);
    }
});

function initOnlineChessEvents() {}

function loadStats() {
    const tbody = document.getElementById('statsHistoryBody');
    if (!tbody) return;
    let localGames = [];
    try { localGames = JSON.parse(localStorage.getItem('chessOnlineHistory') || '[]'); } catch (e) {}

    if (localGames.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="padding: 20px; color: var(--text-secondary);">Історія порожня. Зіграйте першу онлайн-партію з другом!</td></tr>';
        return;
    }
    tbody.innerHTML = '';
    localGames.slice().reverse().forEach(game => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="padding: 10px; border-bottom: 1px solid var(--border-color);">${game.date || '-'}</td>
            <td style="padding: 10px; border-bottom: 1px solid var(--border-color);">${game.white}</td>
            <td style="padding: 10px; border-bottom: 1px solid var(--border-color);">${game.black}</td>
            <td style="padding: 10px; border-bottom: 1px solid var(--border-color); font-weight: bold; color: ${game.result.includes('Нічия') ? 'var(--warning-color)' : 'var(--success-color)'};">${game.result}</td>
        `;
        tbody.appendChild(tr);
    });
}
