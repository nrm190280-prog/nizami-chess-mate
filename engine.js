/* ==========================================
   STOCKFISH ENGINE INTEGRATION
   ========================================== */
function initStockfish() {
    try {
        if (typeof Stockfish === 'undefined') {
            console.warn("Stockfish.js не знайдено. Аналіз ходів вимкнено.");
            engineStatus = 'error';
            return;
        }
        stockfish = new Worker('https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js');
        
        stockfish.onmessage = function(event) {
            const line = event.data;
            if (line.startsWith('info depth')) {
                const match = line.match(/cp (-?\d+)/);
                const mateMatch = line.match(/mate (-?\d+)/);
                
                if (mateMatch) {
                    const mateIn = parseInt(mateMatch[1]);
                    lastEval = mateIn > 0 ? 1000 : -1000;
                    updateEvaluationBar(lastEval);
                } else if (match) {
                    const score = parseInt(match[1]);
                    lastEval = score;
                    updateEvaluationBar(lastEval);
                }
            }
        };

        stockfish.postMessage('uci');
        stockfish.postMessage('isready');
        stockfish.postMessage('setoption name Skill Level value 20');
        engineStatus = 'ready';
        document.getElementById('evaluationBarContainer').style.display = 'block';
        console.log("✅ Stockfish Engine Ready");
    } catch (e) {
        console.error("Stockfish init error:", e);
        engineStatus = 'error';
    }
}

function evaluatePosition(fen) {
    if (!stockfish || engineStatus !== 'ready') return;
    stockfish.postMessage('stop');
    stockfish.postMessage('position fen ' + fen);
    stockfish.postMessage('go depth 15');
}

function updateEvaluationBar(score) {
    const bar = document.getElementById('evaluationBar');
    if (!bar) return;

    let percent = 50;
    const limit = 400; 
    let boundedScore = Math.max(-limit, Math.min(limit, score));
    percent = 50 + (boundedScore / (limit * 2)) * 100;
    bar.style.height = percent + '%';
}
