/* Синхронізація дошки / chess.js та латинські координати */

const UK_FILE_TO_LATIN = { 'а': 'a', 'б': 'b', 'в': 'c', 'г': 'd', 'д': 'e', 'е': 'f', 'є': 'g', 'ж': 'h', 'з': 'h' };

function buildGameFenFromTask(t) {
    if (!t) return 'start';
    const pos = (t.simpleFen || t.fen || '').split(' ')[0];
    if (!pos || pos === 'start') return 'start';
    if (t.fen && t.fen.includes(' ')) {
        try {
            const probe = new Chess(t.fen);
            return probe.fen();
        } catch (e) { /* fallback */ }
    }
    const turn = t.turn === 'b' ? 'b' : 'w';
    return `${pos} ${turn} - - 0 1`;
}

function syncTrainerFromTask(t) {
    currentMoveStep = 0;
    if (!t || (t.simpleFen || t.fen) === 'start') {
        trainerBoard.start();
        trainerGame.reset();
        fixBoardNotationLatin('trainerBoard');
        return;
    }
    const fullFen = buildGameFenFromTask(t);
    try {
        trainerGame.load(fullFen);
    } catch (e) {
        try {
            trainerGame.load(fullFen.split(' ')[0] + ` ${t.turn === 'b' ? 'b' : 'w'} - - 0 1`);
        } catch (e2) {
            trainerGame.reset();
        }
    }
    const posOnly = trainerGame.fen().split(' ')[0];
    trainerBoard.position(posOnly);
    fixBoardNotationLatin('trainerBoard');
}

function syncTrainerBoardFromGame() {
    if (!trainerGame || !trainerBoard) return;
    trainerBoard.position(trainerGame.fen().split(' ')[0]);
    fixBoardNotationLatin('trainerBoard');
}

function fixBoardNotationLatin(boardId) {
    const root = document.getElementById(boardId);
    if (!root) return;
    root.querySelectorAll('.notation').forEach(el => {
        const ch = (el.textContent || '').trim().toLowerCase();
        if (UK_FILE_TO_LATIN[ch]) {
            el.textContent = UK_FILE_TO_LATIN[ch];
            return;
        }
        if (/^[a-h]$/i.test(ch)) el.textContent = ch.toLowerCase();
        if (/^[1-8]$/.test(ch)) el.textContent = ch;
    });
}

function getWinTargetPieceType(category) {
    if (!category) return null;
    if (category.includes('win_knight')) return 'n';
    if (category.includes('win_rook')) return 'r';
    if (category.includes('win_bishop')) return 'b';
    if (category.includes('win_queen')) return 'q';
    return null;
}

/** Чи це взяття потрібної фігури в задачах «виграш …» */
function isWinMaterialCapture(task, from, to, promotion) {
    const target = getWinTargetPieceType(task.category);
    if (!target) return false;
    const g = new Chess(trainerGame.fen());
    let mv;
    try {
        mv = g.move({ from, to, promotion: promotion || 'q' });
    } catch (e) {
        return false;
    }
    return !!(mv && mv.captured && mv.captured.toLowerCase() === target);
}

function explainInvalidMove(pieceCode, from, to) {
    const type = pieceCode ? pieceCode.charAt(1).toLowerCase() : '';
    let msg = 'Недопустимий хід.';
    switch (type) {
        case 'n': msg = 'Кінь ходить буквою «Г» (2+1 клітинки).'; break;
        case 'b': msg = 'Слон ходить лише по діагоналі.'; break;
        case 'r': msg = 'Тура ходить лише по прямій.'; break;
        case 'q':
            if (from && to) {
                const df = Math.abs(from.charCodeAt(0) - to.charCodeAt(0));
                const dr = Math.abs(parseInt(from[1], 10) - parseInt(to[1], 10));
                if (df > 0 && dr > 0 && df !== dr) {
                    msg = 'Ферзь не дістає до цієї клітинки одним ходом. Підведіть ферзя по прямій або діагоналі.';
                } else {
                    msg = 'Ферзь так не ходить. Перевірте, чи немає фігури на шляху.';
                }
            } else msg = 'Ферзь так не ходить.';
            break;
        case 'k': msg = 'Король ходить лише на одну клітинку.'; break;
        case 'p': msg = 'Пішак так не ходить.'; break;
    }
    return msg;
}
