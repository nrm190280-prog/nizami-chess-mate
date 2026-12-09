// ==========================================
// КОНФІГУРАЦІЯ ТА ГЛОБАЛЬНІ ЗМІННІ
// ==========================================

const IS_STATIC_HOST = window.location.hostname.endsWith('github.io') || window.location.protocol === 'file:';
const IS_ADMIN_MODE = new URLSearchParams(window.location.search).get('admin') === '1';
let trainerSelectedSquare = null;
let onlineEventsBound = false;
let isReviewMistakesMode = false;

let editorBoard = null;
let trainerBoard = null;
let editorGame = new Chess(); 
let trainerGame = new Chess(); 
let currentTaskIndex = 0;
let currentMoveStep = 0; 
let editingTaskId = null; 
let savedStartFen = 'start'; 
let tasks = []; 

// === STOCKFISH VARIABLES ===
let stockfish = null;
let engineStatus = 'loading';
let lastEval = 0;
let isAnalysisEnabled = true;

let filteredTasks = [];
let activeCategory = 'all';

let isBoardFrozen = false; // Блокування дошки при покаранні
let lastCropParams = null; // Для збереження координат вирізки
let isSelecting = false;
let startX, startY; 
let isUpdatingFromBoard = false;
let jumpTimeout = null; 
let hintTimeout = null; 
let mateTimeouts = []; // Таймери для анімації мату
let finishTimeout = null; // Таймер завершення ходу (перемога)
let nextTaskTimeout = null; // Таймер переходу до наступної задачі
let taskOrderMode = 'sequence'; // 'sequence' або 'random'

// === ЗМІННІ БЛІЦУ ===
let isBlitzMode = false;
let blitzPlayers = []; 
let blitzTasks = [];   
let blitzGlobalTaskIndex = 0; 
let blitzCurrentPlayerIndex = 0; 
let blitzStartTime = 0;
let blitzState = 'idle'; 
let blitzHintUsed = false; 

// === ДОМАШНЄ ЗАВДАННЯ (посилання для учня) ===
let homeworkMode = false;
let homeworkTeacherView = false;
let homeworkSessionId = null;
let homeworkTasks = [];
let homeworkTaskStartTime = 0;
let homeworkStudentName = '';
let homeworkReportPollTimer = null;

// === МЕРЕЖЕВІ ЗМІННІ ===
let socket = null;
let currentRoom = null;
let isMultiplayer = false;
let isHost = false;
let myName = "Гравець";
// === ЗМІННІ НАГОРОДИ (IPAD) ===
let hintUsedInPractice = false;
let currentRewardStreak = 0;
const REWARD_TARGET = 3; 
const SECRET_WORDS = ['ТИТАН', 'ДРАКОН', 'БЛИСКАВКА', 'АВАНГАРД', 'ФЕНІКС', 'КІБЕР', 'НІНДЗЯ', 'МЕТЕОР'];

// === ЗВУКИ ===
const audioFiles = { 
    'welcome': new Audio('welcome.mp3'), 
    'correct': new Audio('correct.mp3'), 
    'wrong': new Audio('wrong.mp3'), 
    'win': new Audio('win.mp3') 
};

let isSoundEnabled = localStorage.getItem('chessSoundEnabled') !== 'false';

// Ініціалізація кнопки при завантаженні сторінки
window.addEventListener('load', () => {
    const btn = document.getElementById('muteBtn');
    if (btn) btn.innerText = isSoundEnabled ? '🔊' : '🔇';
});

function toggleSound() {
    isSoundEnabled = !isSoundEnabled;
    const btn = document.getElementById('muteBtn');
    if (btn) btn.innerText = isSoundEnabled ? '🔊' : '🔇';
    localStorage.setItem('chessSoundEnabled', isSoundEnabled);
}

function playSound(type) { 
    if (!isSoundEnabled) return;
    if (audioFiles[type]) { 
        audioFiles[type].currentTime = 0; 
        audioFiles[type].play().catch(e=>{}); 
    } 
}

function pieceTheme(piece) { 
    return 'https://chessboardjs.com/img/chesspieces/wikipedia/' + piece + '.png'; 
}

const CATEGORY_NAMES = { 
    'class1': '1 КЛАС: Мат в 1 хід', 
    'win_rook': '2 КЛАС: Виграш тури', 
    'win_knight': '2 КЛАС: Виграш коня', 
    'win_bishop': '2 КЛАС: Виграш слона', 
    'win_queen': '2 КЛАС: Виграш ферзя', 
    'mate2_double': '2 КЛАС: Мат у 2 ходи подвійним шахом', 
    'mate2_sac_queen': '2 КЛАС: Мат у 2 ходи жертвою ферзя', 
    'mate2_sac_rook': '2 КЛАС: Мат у 2 ходи жертвою тури', 
    'mate2_sac_bishop': '2 КЛАС: Мат у 2 ходи жертвою слона', 
    'class3_sac_rook': '3 КЛАС: Мат у 2 ходи жертвою тури',
    'class3_sac_bishop': '3 КЛАС: Мат у 2 ходи жертвою слона',
    'class3_sac_knight': '3 КЛАС: Мат у 2 ходи жертвою коня',
    'class3_mate_queen': '3 КЛАС: Мат у 2 ходи ферзем',
    'class3_mate_rook': '3 КЛАС: Мат у 2 ходи турою',
    'class3_mate_knight': '3 КЛАС: Мат у 2 ходи конем',
    'class3_mate_bishop': '3 КЛАС: Мат у 2 ходи слоном',
    'class3_mate_pawn': '3 КЛАС: Мат у 2 ходи пішаком',
    'class3_draw_stalemate': '3 КЛАС: Нічия / Пат',
    'class3': '3 КЛАС',
    'class4_draw': '4 КЛАС: Нічия / Пат / Вічний шах',
    'class4_win_queen': '4 КЛАС: Виграш ферзя',
    'class4_win_rook': '4 КЛАС: Виграш тури',
    'class4_win_bishop': '4 КЛАС: Виграш слона',
    'class4_win_knight': '4 КЛАС: Виграш коня',
    'class4_how_would_you_play': '4 КЛАС: Як би ви зіграли?'
};

// === PDF VARIABLES ===
let pdfDoc = null;
let pageNum = 1;
let pageRendering = false;
let pageNumPending = null;

// Обчислення сторінки PDF для задачі:
// 1 сторінка = 6 діаграм. Задача 1-6 -> стор. 1, 505-510 -> стор. 85, тощо.
function getPdfPageForTask(task) {
    if (!task) return null;
    let num = null;
    if (task.title && !isNaN(parseInt(task.title))) {
        num = parseInt(task.title);
    } else if (task.id && typeof task.id === 'number' && task.id < 10000) {
        num = task.id;
    }
    if (num !== null && num > 0) {
        return Math.floor((num - 1) / 6) + 1;
    }
    return null;
}

// === PERSISTENCE (indexedDB) ===
const DB_NAME = 'ChessScannerDB';
const STORE_NAME = 'lastFile';
let db = null;

