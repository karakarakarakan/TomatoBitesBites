// =============== 工具与状态 ===============
const LS_KEY = 'pomox_app_state_html_v1';
const now = () => Date.now();
const todayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
const startOfMonth = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(1); return d.getTime(); }
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const randomChoice = (arr) => arr[Math.floor(Math.random() * arr.length)];

// 绑定返回一番赏按钮的点击事件
document.getElementById('btnBackToLottery').addEventListener('click', () => {
    nav('lottery'); // 切换到“一番赏”页面
});

// 十连设置
document.getElementById('btnDraw10').addEventListener('click', () => {
    const pool = getEnabledPool();
    if (!pool) {
        showAlert('未启用任何奖池');
        return;
    }

    if (state.points < 3000) {
        showAlert('积分不足（需要 3000）');
        return;
    }

    addPoints(-3000, 'LOTTERY_COST');
    save();
    document.getElementById('pointBadge').textContent = state.points;

    const results = []; // 用于存储十次抽奖结果

    for (let i = 0; i < 10; i++) {
        const tier = drawTier();
        const prize = pool[tier].length ? randomChoice(pool[tier]) : `${tier}类空奖`;
        results.push({ tier, prize });

        // 记录抽奖日志
        state.lotteryLog.unshift({ ts: Date.now(), tier, prize });
    }

    save();

    // 展示抽奖结果
    showTenDrawResults(results);
});


// 展示十连结果
function showTenDrawResults(results) {
    const alertBox = document.getElementById('customAlert');
    const alertMsg = document.getElementById('customAlertMsg');

    // 构建卡片样式的结果展示内容
    const resultHtml = results
        .map(
            (r, index) =>
                `<div class="border rounded-xl p-3 bg-white/90 shadow text-center flex flex-col items-center">
          <div class="text-lg font-bold mb-2">${r.tier}赏</div>
          <div class="text-sm text-slate-600">${r.prize}</div>
        </div>`
        )
        .join('');

    alertMsg.innerHTML = `
    <div class="text-lg font-semibold mb-3">🎉 十连抽结果</div>
    <div class="p-3 grid grid-cols-2 sm:grid-cols-5 gap-5">
      ${resultHtml}
    </div>
  `;

    alertBox.classList.remove('hidden');
    document.getElementById('customAlertBtn').onclick = () => {
        alertBox.classList.add('hidden');
    };
}

const SCORE_SRC = {
    POMO_BASE: '完成番茄+50',
    POMO_CONSEC: '连续完成奖励',
    POMO_RANDOM_100: '随机+100(5%)',
    POMO_RANDOM_10: '随机+10(10%)',
    DAILY_MILESTONE: '当日里程碑',
    SIGNIN: '签到',
    ADJUST: '开发者调整',
    LOTTERY_COST: '抽奖消耗',
};

const defaultState = {
    settings: { sound: true, volume: 0.7, theme: 'sunset' },
    points: 0,
    pomodoros: [], // { finishedAt }
    sign: { lastDate: '', streak: 0, totalDays: 0, history: [] },
    dayMilestones: { date: '', hits: [] },
    currentConsec: 0,
    devUnlocked: false,
    lottery: { A: ['稀有吧唧', '限定皮肤', '吃顿大餐'], B: ['买本书', '看场电影', '喝什么好呢'], C: ['甜麻薯1个', '耍会儿手机', '散会步吧'] },
    lotteryLog: [],
    ledger: [], // {ts, delta, reason, meta}
    pools: [], // 奖池设置
};

function load() { try { const raw = localStorage.getItem(LS_KEY); return raw ? { ...defaultState, ...JSON.parse(raw) } : defaultState } catch (e) { return defaultState } }
function save() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }

function addPoints(delta, reason, meta) { state.points += delta; state.ledger.unshift({ ts: now(), delta, reason, meta }); }
function consecExtraDelta(prev) { const newC = prev + 1; const prevSq = (prev - 1) >= 0 ? (prev - 1) * (prev - 1) : 0; return 5 * (((newC - 1) * (newC - 1)) - prevSq); }
function milestoneAward(cnt) { const m = { 3: 25, 6: 75, 8: 100 }; return m[cnt] || 0; }

document.addEventListener('DOMContentLoaded', () => {
    // 重置当前连续
    state.currentConsec = 0;
    save(); // 保存状态
    updateConsecBadge(); // 更新显示
    const lastview = localStorage.getItem('lastView') || 'home'; // 默认显示首页
    nav(lastview); // 切换到上一次的页面
    if (!state.pools || state.pools.length === 0) {
        state.pools = [...DEFAULT_POOL];
        save();
    }

    // 初始化奖池标题
    updateCurrentPoolTitle();

    // 切换到上一次的页面
    const lastView = localStorage.getItem('lastView') || 'home'; // 默认显示首页
    nav(lastview);

});

function updateConsecBadge() {
    $('#consecBadge').textContent = '当前连续：' + state.currentConsec;
}

// =============== 主题与声音 ===============
function applyTheme() {
    const root = document.body;
    const t = state.settings.theme;
    const map = {
        ocean: ['from-sky-50', 'via-cyan-50', 'to-indigo-50'],
        aurora: ['from-emerald-50', 'via-teal-50', 'to-lime-50'],
        candy: ['from-pink-50', 'via-rose-50', 'to-amber-50'],
        mono: ['from-slate-50', 'via-gray-50', 'to-zinc-50'],
        sunset: ['from-rose-50', 'via-sky-50', 'to-emerald-50'],
    };
    root.className = 'min-h-screen bg-gradient-to-br text-slate-800 ' + map[t].join(' ');
}
function useBeep() {
    const ctxRef = { current: null };
    const ensure = () => { if (!ctxRef.current) ctxRef.current = new (window.AudioContext || window.webkitAudioContext)(); };
    const play = (seq) => { if (!state.settings.sound) return; try { ensure(); const ctx = ctxRef.current; let t = ctx.currentTime; seq.forEach(([f, d]) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.value = state.settings.volume; o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d / 1000); t += d / 1000 * 1.05; }); } catch (e) { } };
    return {
        start: () => play([[660, 120], [880, 120]]), pause: () => play([[440, 160]]), workDone: () => play([[880, 150], [988, 150], [1046, 220]]), breakDone: () => play([[523, 150], [659, 200]]), lottery: () => play([[392, 100], [523, 100], [659, 160]]), success: () => play([[784, 140], [988, 200]])
    };
}

// =============== 全局状态与元素 ===============
const state = load();
// 清理迁移：移除历史中的“抽奖产出”记录
if (state && Array.isArray(state.ledger)) {
    state.ledger = state.ledger.filter(l => l.reason !== 'LOTTERY_GAIN');
    save();
}
const beep = useBeep();
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// 顶部与首页信息
$('#pointBadge').textContent = state.points;
$('#themeSelect').value = state.settings.theme;
$('#soundToggle').checked = state.settings.sound;
$('#year').textContent = new Date().getFullYear();

function refreshTodayInfo() {
    const day = todayKey(new Date());
    const count = state.pomodoros.filter(p => todayKey(new Date(p.finishedAt)) === day).length;
    $('#todayCount').textContent = '今日已完成：' + count;
    $('#consecBadge').textContent = '当前连续：' + state.currentConsec;
}
refreshTodayInfo();

// 主题 & 声音
$('#themeSelect').addEventListener('change', e => { state.settings.theme = e.target.value; applyTheme(); save(); });
$('#soundToggle').addEventListener('change', e => { state.settings.sound = e.target.checked; save(); });
applyTheme();

// =============== 视图切换 ===============
const views = ['home', 'sign', 'lottery', 'stats', 'dev', 'ledger', "help", "pool-settings"];
function nav(to) {
    views.forEach(v => document.getElementById('view-' + v).classList.toggle('hidden', v !== to));
    localStorage.setItem('lastView', to); // 保存当前页面到 localStorage
}
document.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', () => nav('home')));
document.querySelectorAll('[data-link]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); const to = a.getAttribute('data-link'); nav(to); if (to === 'stats') { drawAllCharts(); } if (to === 'sign') { renderCalendar(); renderStreakStats(); } if (to === 'ledger') { buildLedgerFilterOptions(); renderLedgerPage(); } }));

// =============== 开发者密码弹窗 ===============
function showDevPwdDialog(callback) {
    const dialog = document.getElementById('devPwdDialog');
    const input = document.getElementById('devPwdInput');
    dialog.classList.remove('hidden');
    input.value = '';
    input.focus();

    function close() {
        dialog.classList.add('hidden');
        document.getElementById('devPwdOk').onclick = null;
        document.getElementById('devPwdCancel').onclick = null;
    }

    document.getElementById('devPwdOk').onclick = function () {
        close();
        callback(input.value);
    };
    document.getElementById('devPwdCancel').onclick = function () {
        close();
        callback(null);
    };
}

// 标题点击 5 次解锁开发者
let clickCount = 0; let clickTimer = null;
$('#appTitle').addEventListener('click', () => {
    clickCount++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { clickCount = 0; }, 1200);
    if (clickCount >= 5) {
        showDevPwdDialog(function (pwd) {
            if (pwd === '8424') {
                state.devUnlocked = true;
                save();
                showAlert('开发者模式已解锁');
                nav('dev');
                updateDevStatus(); // 更新开发者模式状态
            } else if (pwd !== null) {
                showAlert('密码错误');
            }
            clickCount = 0;
        });
    }
});
$('#devBtn').addEventListener('click', () => nav('dev'));

// =============== 积分记录面板 ===============
function fmtTs(ts) {
    try { return new Date(ts).toLocaleString(); } catch (e) { return String(ts); }
}
function renderLedger() {
    const wrap = $('#ledgerList');
    if (!wrap) return;
    const list = state.ledger || [];
    wrap.innerHTML = list.length ? '' : '<div class="text-slate-500">暂无记录</div>';
    list.forEach((l, idx) => {
        const row = document.createElement('div');
        row.className = 'py-2 flex items-center justify-between';
        const left = document.createElement('div');
        const reason = SCORE_SRC[l.reason] || l.reason;
        left.innerHTML = `<div class="font-medium">${reason}</div><div class="text-xs text-slate-500">${fmtTs(l.ts)}</div>`;
        const right = document.createElement('div');
        right.className = 'font-bold ' + (l.delta >= 0 ? 'text-emerald-600' : 'text-rose-600');
        right.textContent = (l.delta >= 0 ? '+' : '') + l.delta;
        row.appendChild(left);
        row.appendChild(right);
        wrap.appendChild(row);
    });
}
const ledgerPanel = $('#ledgerPanel');
const btnLedger = $('#btnLedger');
const btnLedgerClose = $('#btnLedgerClose');
if (btnLedger) {
    btnLedger.addEventListener('click', () => { if (ledgerPanel) { ledgerPanel.classList.toggle('hidden'); renderLedger(); } });
}
if (btnLedgerClose) {
    btnLedgerClose.addEventListener('click', () => { if (ledgerPanel) { ledgerPanel.classList.add('hidden'); } });
}

let quick = { work: 25, rest: 5, running: false, phase: 'work', remaining: 25 * 60, timer: null, loopsTarget: 4, loopsDone: 0 };

function refreshTodayInfo() {
    const day = todayKey(new Date());
    const lastRefreshDate = localStorage.getItem('lastRefreshDate');

    // 如果日期不一致，重置今日完成计数
    if (lastRefreshDate !== day) {
        localStorage.setItem('lastRefreshDate', day);
        state.pomodoros = state.pomodoros.filter(p => todayKey(new Date(p.finishedAt)) === day); // 保留当天记录
        save();
    }

    const count = state.pomodoros.filter(p => todayKey(new Date(p.finishedAt)) === day).length;
    $('#todayCount').textContent = '今日已完成：' + count;
    $('#consecBadge').textContent = '当前连续：' + state.currentConsec;
}

function updateQuickUI() {
    if (!quick.running && quick.remaining === quick.work * 60) {
        // 如果计时器未运行且尚未开始
        $('#quickPhase').textContent = '未开始 ⏳';
    } else if (!quick.running) {
        // 如果计时器暂停
        $('#quickPhase').textContent = quick.phase === 'work' ? '专注中 🔥 (已暂停)' : '休息中 🪴 (已暂停)';
    } else {
        // 如果计时器正在运行
        $('#quickPhase').textContent = quick.phase === 'work' ? '专注中 🔥' : '休息中 🪴';
    }

    const m = String(Math.floor(quick.remaining / 60)).padStart(2, '0');
    const s = String(Math.floor(quick.remaining % 60)).padStart(2, '0');
    $('#quickClock').textContent = `${m}:${s}`;
    const total = (quick.phase === 'work' ? quick.work : quick.rest) * 60;
    const deg = (1 - quick.remaining / Math.max(total, 1)) * 360;

    // 根据工作或休息阶段设置颜色
    const color = quick.phase === 'work' ? '#fb7185' : '#34d399'; // 红色（工作）和绿色（休息）
    $('#quickRing').style.background = `conic-gradient(${color} ${deg}deg, rgba(255,255,255,0.6) 0deg)`;

    // 动态计算下次完成番茄钟的积分（不包含随机奖励）
    const basePoints = 50; // 基础奖励
    const consecutiveBonus = consecExtraDelta(state.currentConsec || 0); // 连续奖励
    const nextPoints = basePoints + consecutiveBonus;

    $('#quickPoints').textContent = nextPoints; // 更新下次获得的积分显示
    $('#pointBadge').textContent = state.points;

    // 循环状态
    try {
        const st = document.getElementById('quickLoopsStatus');
        if (st) {
            st.textContent = `循环：${quick.loopsDone || 0}/${quick.loopsTarget || 0}`;
        }
    } catch (e) { }
}


function quickTick() {
    if (!quick.running) return;
    if (quick.remaining <= 0) {
        if (quick.phase === 'work') {
            // 完成奖励
            state.pomodoros.unshift({ finishedAt: now() });
            addPoints(50, 'POMO_BASE');
            const delta = consecExtraDelta(state.currentConsec || 0);
            if (delta > 0) addPoints(delta, 'POMO_CONSEC', { consec: (state.currentConsec || 0) + 1 });
            state.currentConsec = (state.currentConsec || 0) + 1;
            const r = Math.random(); if (r < 0.05) addPoints(100, 'POMO_RANDOM_100'); else if (r < 0.15) addPoints(10, 'POMO_RANDOM_10');
            const day = todayKey(new Date()); if (state.dayMilestones.date !== day) { state.dayMilestones = { date: day, hits: [] }; }
            const todayCount = state.pomodoros.filter(p => todayKey(new Date(p.finishedAt)) === day).length;
            const award = milestoneAward(todayCount);
            if (award > 0 && !state.dayMilestones.hits.includes(todayCount)) { addPoints(award, 'DAILY_MILESTONE', { milestone: todayCount }); state.dayMilestones.hits.push(todayCount); }
            save(); refreshTodayInfo();
            // 完成一个番茄（工作段）
            quick.loopsDone = (quick.loopsDone || 0) + 1;
            beep.workDone();
            // 若达到目标循环次数，则停表并复位到工作段起点
            if (quick.loopsTarget > 0 && quick.loopsDone >= quick.loopsTarget) {
                quick.running = false; quick.phase = 'work'; quick.remaining = quick.work * 60;
                showAlert(`本轮已完成 ${quick.loopsDone} 个番茄，已结束。`);
            } else {
                quick.phase = 'break'; quick.remaining = quick.rest * 60; quick.running = true;
            }
        } else {
            beep.breakDone();
            quick.phase = 'work'; quick.remaining = quick.work * 60; quick.running = true;
        }
    } else {
        quick.remaining -= 1;
    }
    updateQuickUI();
}
setInterval(quickTick, 1000);
$('#quickStart').addEventListener('click', () => {
    quick.work = clamp(parseFloat($('#quickWork').value || '25'), 0.1, 600); // 支持小数
    quick.rest = clamp(parseFloat($('#quickBreak').value || '5'), 0.1, 600); // 支持小数
    quick.loopsTarget = clamp(parseInt($('#quickLoops').value || '4'), 1, 999);
    quick.loopsDone = 0;
    quick.phase = 'work';
    quick.remaining = quick.work * 60; // 将分钟转换为秒
    quick.running = true;
    $('#quickStart').classList.add('hidden');
    $('#quickPause').classList.remove('hidden');
    beep.start();
    updateQuickUI();
});
$('#quickPause').addEventListener('click', () => {
    quick.running = false; // 设置为暂停状态
    clearInterval(quick.timer); // 停止计时器
    $('#quickPause').classList.add('hidden');
    $('#quickStart').classList.remove('hidden');
    updateQuickUI(); // 更新界面
});
$('#quickReset').addEventListener('click', () => { quick.running = false; quick.phase = 'work'; quick.remaining = quick.work * 60; quick.loopsDone = 0; save(); updateQuickUI(); });
updateQuickUI();



// =============== Ledger 工具：过滤 / 排序 / 导出 ===============
function beginningOfMonth(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), 1); x.setHours(0, 0, 0, 0); return x;
}
function endOfDay(d) {
    const x = new Date(d); x.setHours(23, 59, 59, 999); return x;
}
function getFilteredAndSortedLedger() {
    const list = state.ledger || [];
    const reasonSel = document.getElementById('ledgerFilter');
    const rangeSel = document.getElementById('timeRange');
    const fromEl = document.getElementById('dateFrom');
    const toEl = document.getElementById('dateTo');
    const sortField = (document.getElementById('sortField') || { value: 'time' }).value;
    const sortOrder = (document.getElementById('sortOrder') || { value: 'desc' }).value;

    const activeReason = reasonSel ? reasonSel.value : 'ALL';
    const now = new Date();
    let fromTs = null, toTs = null;
    if (rangeSel) {
        const mode = rangeSel.value;
        if (mode === 'LAST7') {
            const from = new Date(now.getTime() - 6 * 24 * 3600 * 1000); from.setHours(0, 0, 0, 0);
            const to = endOfDay(now);
            fromTs = +from; toTs = +to;
        } else if (mode === 'MONTH') {
            const from = beginningOfMonth(now);
            const to = endOfDay(now);
            fromTs = +from; toTs = +to;
        } else if (mode === 'CUSTOM') {
            const f = fromEl && fromEl.value ? new Date(fromEl.value + 'T00:00:00') : null;
            const t = toEl && toEl.value ? new Date(toEl.value + 'T23:59:59') : null;
            if (f) fromTs = +f; if (t) toTs = +t;
        }
    }

    // 1) 原因筛选
    let arr = activeReason === 'ALL' ? list.slice() : list.filter(l => l.reason === activeReason);
    // 2) 时间筛选
    arr = arr.filter(l => {
        if (fromTs != null && +l.ts < fromTs) return false;
        if (toTs != null && +l.ts > toTs) return false;
        return true;
    });
    // 3) 排序
    arr.sort((a, b) => {
        let av = sortField === 'delta' ? (a.delta || 0) : (a.ts || 0);
        let bv = sortField === 'delta' ? (b.delta || 0) : (b.ts || 0);
        if (sortOrder === 'asc') return av - bv;
        return bv - av;
    });
    return arr;
}

function exportLedgerCSV() {
    const rows = getFilteredAndSortedLedger();
    const header = ['时间', '项目', '变动'];
    const lines = [header.join(',')];
    rows.forEach(l => {
        const t = fmtTs(l.ts).replace(/,/g, ' ');
        const reason = (SCORE_SRC[l.reason] || l.reason).replace(/,/g, ' ');
        const delta = (l.delta >= 0 ? '+' : '') + l.delta;
        lines.push([t, reason, delta].join(','));
    });
    const csv = '\ufeff' + lines.join('\n'); // BOM 以便 Excel 正确识别 UTF-8
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    a.href = url;
    a.download = `积分记录_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 0);
}

// =============== 积分记录页面 ===============
function fmtTs(ts) {
    try { return new Date(ts).toLocaleString(); } catch (e) { return String(ts); }
}

function buildLedgerFilterOptions() {
    const sel = $('#ledgerFilter'); if (!sel) return;
    // collect reason codes present in ledger
    const list = state.ledger || [];
    const codes = Array.from(new Set(list.map(l => l.reason))).filter(Boolean);
    // clear (keep '全部' as first option)
    sel.innerHTML = '';
    const optAll = document.createElement('option'); optAll.value = 'ALL'; optAll.textContent = '全部'; sel.appendChild(optAll);
    codes.forEach(code => {
        const opt = document.createElement('option');
        const label = SCORE_SRC[code] || code;
        opt.value = code;
        opt.textContent = label;
        sel.appendChild(opt);
    });
}

// 渲染积分记录页面
function renderLedgerPage() {
    const wrap = $('#ledgerList');
    if (!wrap) return;
    const rows = getFilteredAndSortedLedger();
    wrap.innerHTML = rows.length ? '' : '<div class="text-slate-500">暂无记录</div>';
    rows.forEach((l) => {
        const row = document.createElement('div');
        row.className = 'py-2 flex text-center';
        const time = document.createElement('div'); time.className = 'flex-1'; time.textContent = fmtTs(l.ts);
        const reasonDiv = document.createElement('div'); reasonDiv.className = 'flex-1'; reasonDiv.textContent = (SCORE_SRC[l.reason] || l.reason);
        const deltaDiv = document.createElement('div'); deltaDiv.className = 'flex-1 font-bold ' + (l.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'); deltaDiv.textContent = (l.delta >= 0 ? '+' : '') + l.delta;
        row.appendChild(time); row.appendChild(reasonDiv); row.appendChild(deltaDiv);
        wrap.appendChild(row);
    });
}


// 交互监听：筛选与排序
document.addEventListener('change', (e) => {
    const id = e.target && e.target.id;
    if (id === 'ledgerFilter' || id === 'timeRange' || id === 'sortField' || id === 'sortOrder' || id === 'dateFrom' || id === 'dateTo') {
        // 若选择“自定义”，显示日期输入
        if (id === 'timeRange') {
            const cd = document.getElementById('customDates');
            if (cd) { cd.classList.toggle('hidden', e.target.value !== 'CUSTOM'); }
        }
        renderLedgerPage();
    }
});
// 导出 CSV
document.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'exportCSV') {
        exportLedgerCSV();
    }
});

// =============== 签到日历 ===============
let calState = (() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() }; })();
function firstDayOfMonth(y, m) { return new Date(y, m, 1); }
function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
function renderCalendar() {
    const titleEl = document.getElementById('calTitle');
    const gridEl = document.getElementById('calGrid');
    if (!titleEl || !gridEl) return;
    const y = calState.year, m = calState.month;
    titleEl.textContent = `${y} 年 ${m + 1} 月`;
    const first = firstDayOfMonth(y, m);
    const startWeekday = first.getDay();
    const dim = daysInMonth(y, m);
    const signed = new Set((state.sign && state.sign.history) ? state.sign.history : []);
    const cells = [];
    const prevDim = daysInMonth(y, (m - 1 + 12) % 12);
    for (let i = 0; i < startWeekday; i++) {
        const dayNum = prevDim - startWeekday + 1 + i;
        cells.push({ type: 'prev', day: dayNum, real: new Date(y, m - 1, dayNum) });
    }
    for (let d = 1; d <= dim; d++) { cells.push({ type: 'cur', day: d, real: new Date(y, m, d) }); }
    while (cells.length % 7 !== 0 || cells.length < 42) {
        const d = cells.length - (startWeekday + dim) + 1;
        cells.push({ type: 'next', day: d, real: new Date(y, m + 1, d) });
    }
    gridEl.innerHTML = '';
    const todayStr = todayKey(new Date());
    cells.forEach(c => {
        const cell = document.createElement('div');
        cell.className = 'cal-cell' + (c.type !== 'cur' ? ' muted' : '');
        const yyyy = c.real.getFullYear();
        const mm = String(c.real.getMonth() + 1).padStart(2, '0');
        const dd = String(c.real.getDate()).padStart(2, '0');
        const key = `${yyyy}-${mm}-${dd}`;
        const day = document.createElement('div'); day.className = 'day'; day.textContent = c.day;
        const mark = document.createElement('div'); mark.className = 'mark'; mark.textContent = signed.has(key) ? '✅' : (key === todayStr ? '•' : '');
        cell.appendChild(day); cell.appendChild(mark); gridEl.appendChild(cell);
    });
}
document.addEventListener('click', e => {
    if (e.target && e.target.id === 'calPrev') { if (calState.month === 0) { calState.month = 11; calState.year--; } else { calState.month--; } renderCalendar(); renderStreakStats(); }
    if (e.target && e.target.id === 'calNext') { if (calState.month === 11) { calState.month = 0; calState.year++; } else { calState.month++; } renderCalendar(); renderStreakStats(); }
});



// =============== 签到连续统计 ===============
function ymd(d) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}
function parseHistory(hist) {
    if (!hist || !hist.length) return [];
    const uniq = Array.from(new Set(hist));
    const dates = uniq.map(s => new Date(s + 'T00:00:00')).filter(d => !isNaN(d));
    dates.sort((a, b) => a - b);
    return dates;
}
function computeStreakStats(hist) {
    const dates = parseHistory(hist);
    if (dates.length === 0) {
        return { maxLen: 0, maxStart: null, maxEnd: null, breaks: [] };
    }
    let maxLen = 1, curLen = 1;
    let maxStart = dates[0], maxEnd = dates[0];
    let curStart = dates[0];
    const breaks = [];
    for (let i = 1; i < dates.length; i++) {
        const prev = dates[i - 1];
        const curr = dates[i];
        const diffDays = Math.round((curr - prev) / 86400000);
        if (diffDays === 1) {
            curLen += 1;
        } else {
            // 记录断点：prev -> curr 之间出现了 gap
            breaks.push({ from: ymd(prev), to: ymd(curr), gapDays: diffDays - 1 });
            // 结算当前连续
            if (curLen > maxLen) { maxLen = curLen; maxStart = curStart; maxEnd = prev; }
            curLen = 1; curStart = curr;
        }
        // 最后一段收尾
        if (i === dates.length - 1) {
            if (curLen > maxLen) { maxLen = curLen; maxStart = curStart; maxEnd = curr; }
        }
    }
    // 如果历史只有一天
    if (dates.length === 1) { maxStart = dates[0]; maxEnd = dates[0]; }
    return { maxLen, maxStart, maxEnd, breaks };
}
function renderStreakStats() {
    const elMax = document.getElementById('streakMax');
    const elBreaks = document.getElementById('streakBreaks');
    if (!elMax || !elBreaks) return;
    const hist = (state.sign && state.sign.history) ? state.sign.history : [];
    const st = computeStreakStats(hist);
    if (st.maxLen > 0) {
        const range = (st.maxStart && st.maxEnd) ? `（${ymd(st.maxStart)} 至 ${ymd(st.maxEnd)}）` : '';
        elMax.textContent = `最长连续：${st.maxLen} 天 ${range}`;
    } else {
        elMax.textContent = '最长连续：—';
    }
    if (st.breaks.length === 0) {
        elBreaks.textContent = '断点：无';
    } else {
        // 仅显示最近 5 个断点，格式：YYYY-MM-DD → YYYY-MM-DD（间隔 n 天）
        const recent = st.breaks.slice(-5);
        elBreaks.innerHTML = '断点：' + recent.map(b => `${b.from} → ${b.to}（间隔 ${b.gapDays} 天）`).join('；');
    }
}


// =============== 签到 ===============
function refreshSign() { const s = state.sign; $('#signLast').textContent = '上次签到：' + (s.lastDate || '—'); $('#signStreak').textContent = '连续：' + s.streak + ' 天（上限 30）'; $('#signTotal').textContent = '累计签到：' + (s.totalDays || 0) + ' 天'; renderCalendar(); renderStreakStats(); }
refreshSign();
$('#btnSign').addEventListener('click', () => {
    const day = todayKey(new Date()); if (state.sign.lastDate === day) { showAlert('今日已签到'); $('#btnSign').textContent = '✒ 今日已签'; return; }
    const y = todayKey(new Date(Date.now() - 24 * 3600 * 1000)); let next = state.sign.lastDate === y ? state.sign.streak + 1 : 1; next = Math.min(next, 30);
    if (!state.sign.history) state.sign.history = []; if (!state.sign.history.includes(day)) state.sign.history.push(day); state.sign = { lastDate: day, streak: next, totalDays: (state.sign.totalDays || 0) + 1, history: state.sign.history };
    const reward = next * 10; addPoints(reward, 'SIGNIN', { streak: next }); beep.success(); save(); refreshSign(); $('#btnSign').textContent = '✒ 今日已签'; $('#pointBadge').textContent = state.points; showAlert(`签到成功，奖励 ${reward} 分（连续 ${next} 天）`); renderStreakStats();
});

// =============== 一番赏记录 ===============
function fmtTs(ts) { try { return new Date(ts).toLocaleString(); } catch (e) { return String(ts); } }
function renderLotteryLog() {
    const wrap = $('#lotteryLogList'); if (!wrap) return;
    const list = (state.lotteryLog && Array.isArray(state.lotteryLog)) ? state.lotteryLog : [];
    wrap.innerHTML = list.length ? '' : '<div class="text-slate-500 p-2 text-center">暂无记录</div>';
    list.forEach((r) => {
        const row = document.createElement('div');
        row.className = 'py-2 flex text-center';
        const time = document.createElement('div'); time.className = 'flex-1'; time.textContent = fmtTs(r.ts);
        const tier = document.createElement('div'); tier.className = 'flex-1'; tier.textContent = (r.tier + '赏');
        const prize = document.createElement('div'); prize.className = 'flex-1'; prize.textContent = r.prize;
        row.appendChild(time); row.appendChild(tier); row.appendChild(prize);
        wrap.appendChild(row);
    });
}
(function attachLotteryLogHandlers() {
    const btn = document.getElementById('btnLotteryLog');
    const panel = document.getElementById('lotteryLogPanel');
    const close = document.getElementById('btnLotteryLogClose');
    if (btn && panel) {
        btn.addEventListener('click', () => { panel.classList.toggle('hidden'); renderLotteryLog(); });
    }
    if (close && panel) {
        close.addEventListener('click', () => panel.classList.add('hidden'));
    }
})();

const tierProb = { A: 0.03, B: 0.085, C: 0.885 };
function drawTier() { const r = Math.random(); if (r < tierProb.A) return 'A'; else if (r < tierProb.A + tierProb.B) return 'B'; return 'C'; }
function getEnabledPool() {
    const enabledPool = state.pools.find((pool) => pool.enabled);
    if (!enabledPool && state.pools.length > 0) {
        state.pools[0].enabled = true; // 默认启用第一个奖池
        save();
        return state.pools[0];
    }
    return enabledPool;
}

document.getElementById('btnDraw').addEventListener('click', () => {
    const pool = getEnabledPool();
    if (!pool) {
        showAlert('未启用任何奖池');
        return;
    }

    if (state.points < 300) {
        showAlert('积分不足（需要 300）');
        return;
    }

    addPoints(-300, 'LOTTERY_COST');
    save();
    document.getElementById('pointBadge').textContent = state.points;

    const wrap = document.getElementById('flipWrap');
    wrap.classList.remove('rotate-y-180');
    document.getElementById('lotteryResult').classList.add('hidden');

    setTimeout(() => wrap.classList.add('rotate-y-180'), 100);
    setTimeout(() => {
        const tier = drawTier();
        const prize = pool[tier].length ? randomChoice(pool[tier]) : `${tier}类空奖`;
        document.getElementById('lotteryPrize').textContent = prize;
        document.getElementById('lotteryTier').textContent = tier + '赏';
        document.getElementById('lotteryResult').classList.remove('hidden');

        // 记录抽奖日志
        state.lotteryLog.unshift({ ts: Date.now(), tier, prize });
        save();
    }, 900);
});
// 奖池设置
//const dlg = document.getElementById('poolDialog');
//$('#btnPool').addEventListener('click', () => { $('#poolA').value = state.lottery.A.join('\n'); $('#poolB').value = state.lottery.B.join('\n'); $('#poolC').value = state.lottery.C.join('\n'); dlg.showModal(); });
//$('#poolSave').addEventListener('click', (e) => { e.preventDefault(); state.lottery = { A: $('#poolA').value.split(/\n+/).filter(Boolean), B: $('#poolB').value.split(/\n+/).filter(Boolean), C: $('#poolC').value.split(/\n+/).filter(Boolean) }; save(); dlg.close(); });

// =============== 统计（Chart.js） ===============
let charts = {};
function drawAllCharts() {
    // 当日按小时
    const today = todayKey(new Date()); const byHour = Array.from({ length: 24 }, (_, h) => 0);
    state.pomodoros.forEach(p => { const d = new Date(p.finishedAt); if (todayKey(d) === today) byHour[d.getHours()]++; });
    charts.hour && charts.hour.destroy(); charts.hour = new Chart(document.getElementById('chartHour'), { type: 'bar', data: { labels: byHour.map((_, i) => i + ':00'), datasets: [{ label: '完成数', data: byHour }] }, options: { responsive: true, maintainAspectRatio: false } });

    // 最近7天
    const end = startOfDay(now()); const start = end - 6 * 24 * 3600 * 1000; const by7 = Array.from({ length: 7 }, () => 0);
    state.pomodoros.forEach(p => { const d = startOfDay(p.finishedAt); if (d >= start && d <= end) { const idx = Math.floor((d - start) / (24 * 3600 * 1000)); by7[idx]++; } });
    charts.d7 && charts.d7.destroy(); charts.d7 = new Chart(document.getElementById('chart7'), { type: 'bar', data: { labels: by7.map((_, i) => { const dd = new Date(start + i * 24 * 3600 * 1000); return dd.toISOString().slice(5, 10); }), datasets: [{ label: '完成数', data: by7 }] }, options: { responsive: true, maintainAspectRatio: false } });

    // 当月
    const sMonth = startOfMonth(now()); const base = new Date(sMonth); const daysInMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate(); const byM = Array.from({ length: daysInMonth }, () => 0);
    state.pomodoros.forEach(p => { const d = new Date(p.finishedAt); if (d.getTime() >= sMonth && d.getMonth() === base.getMonth()) { byM[d.getDate() - 1]++; } });
    charts.month && charts.month.destroy(); charts.month = new Chart(document.getElementById('chartMonth'), { type: 'bar', data: { labels: byM.map((_, i) => String(i + 1)), datasets: [{ label: '完成数', data: byM }] }, options: { responsive: true, maintainAspectRatio: false } });

    // 积分收支与来源
    const byReason = {}; state.ledger.forEach(l => { const key = SCORE_SRC[l.reason] || l.reason; byReason[key] = (byReason[key] || 0) + l.delta; });
    const labels = Object.keys(byReason); const data = labels.map(k => byReason[k]);
    charts.ledger && charts.ledger.destroy(); charts.ledger = new Chart(document.getElementById('chartLedger'), { type: 'bar', data: { labels, datasets: [{ label: '积分变化', data }] }, options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y' } });
}

// =============== 开发者面板 ===============
$('#devLockBtn').addEventListener('click', () => {
    showConfirm('确定关闭开发者模式？', (confirmed) => {
        if (confirmed) {
            state.devUnlocked = false;
            save();
            updateDevStatus(); // 更新开发者模式状态
            showAlert('开发者模式已关闭');
        }
    });
});

$('#devApply').addEventListener('click', () => {
    if (!state.devUnlocked) {
        showAlert('未解锁开发者模式');
        return;
    }

    // 使用自定义确认弹窗
    showConfirm('确定应用？此操作不可撤销。', function (confirmed) {
        if (!confirmed) return; // 如果用户取消，则不执行后续逻辑

        const pts = parseInt($('#devPts').value || '0'); // 修改积分
        const add = parseInt($('#devPomos').value || '0'); // 增加番茄钟数量

        if (pts) addPoints(pts, 'ADJUST');
        for (let i = 0; i < add; i++) {
            state.pomodoros.unshift({ finishedAt: now() });
        }

        // 重新计算当前连续完成的番茄钟数量
        const today = todayKey(new Date());
        const todayPomodoros = state.pomodoros.filter(p => todayKey(new Date(p.finishedAt)) === today);
        state.currentConsec = todayPomodoros.length;

        save(); // 保存状态
        refreshTodayInfo(); // 刷新今日信息
        updateQuickUI(); // 更新 UI

        $('#pointBadge').textContent = state.points;

        showAlert('已应用');
    });
});

$('#devClear').addEventListener('click', () => {
    showConfirm('确定清空所有本地数据？此操作不可恢复。', function (ok) {
        if (ok) {
            localStorage.removeItem(LS_KEY);
            state = { ...defaultState, pools: DEFAULT_POOL }; // 恢复默认奖池
            $('#pointBadge').textContent = state.points;
            save();

            location.reload();

            nav('home')
        }
    });
});


const DEFAULT_POOL = [
    {
        name: '默认奖池',
        enabled: true,
        A: ['海景吧唧', '限定皮肤', '吃顿大餐'],
        B: ['买本书', '看场电影', '喝什么好呢'],
        C: ['甜麻薯1个', '耍10分钟手机', '散个步吧'],
    },
];

// 渲染奖池设置页面
function renderPoolSettings() {
    const poolList = document.getElementById('poolList');
    poolList.innerHTML = '';

    state.pools.forEach((pool, index) => {
        const poolDiv = document.createElement('div');
        poolDiv.className = 'border rounded p-4 bg-white/70';

        poolDiv.innerHTML = `
      <div class="flex justify-between items-center mb-3">
        <input type="text" class="border rounded px-2 py-1 flex-1" value="${pool.name}" placeholder="奖池名称" data-index="${index}" />
        <label class="flex items-center gap-2 ml-4">
          <input type="radio" name="enabledPool" ${pool.enabled ? 'checked' : ''} data-index="${index}" />
          启用该奖池
        </label>
      </div>
      <div class="grid sm:grid-cols-3 gap-3">
        <label class="block">
          <span class="block mb-1">A 赏</span>
          <textarea class="w-full border rounded px-2 py-1" rows="4" data-type="A" data-index="${index}">${pool.A.join('\n')}</textarea>
        </label>
        <label class="block">
          <span class="block mb-1">B 赏</span>
          <textarea class="w-full border rounded px-2 py-1" rows="4" data-type="B" data-index="${index}">${pool.B.join('\n')}</textarea>
        </label>
        <label class="block">
          <span class="block mb-1">C 赏</span>
          <textarea class="w-full border rounded px-2 py-1" rows="4" data-type="C" data-index="${index}">${pool.C.join('\n')}</textarea>
        </label>
      </div>
      <div class="flex justify-center items-center">
        <button class="border rounded px-3 py-2 mt-3 text-red-600" data-delete="${index}">🗑️ 删除奖池</button>
      </div>
    `;

        poolList.appendChild(poolDiv);
    });
}

// 添加奖池
document.getElementById('addPoolBtn').addEventListener('click', () => {
    state.pools.push({
        name: `奖池 ${state.pools.length + 1}`,
        enabled: false,
        A: [],
        B: [],
        C: [],
    });
    save();
    renderPoolSettings();
});

// 更新奖池数据
document.getElementById('poolList').addEventListener('input', (e) => {
    const index = e.target.dataset.index;
    if (e.target.type === 'text') {
        state.pools[index].name = e.target.value;
    } else if (e.target.tagName === 'TEXTAREA') {
        const type = e.target.dataset.type;
        state.pools[index][type] = e.target.value.split('\n').filter(Boolean);
    }
    save();
});

// 启用奖池
document.getElementById('poolList').addEventListener('change', (e) => {
    if (e.target.name === 'enabledPool') {
        state.pools.forEach((pool, i) => {
            pool.enabled = i === parseInt(e.target.dataset.index);
        });
        save();
    }
});

// 删除奖池
document.getElementById('poolList').addEventListener('click', (e) => {
    if (e.target.dataset.delete !== undefined) {
        const index = parseInt(e.target.dataset.delete);
        state.pools.splice(index, 1);
        save();
        renderPoolSettings();
    }
});

// 进入奖池设置页面
document.getElementById('btnPool').addEventListener('click', () => {
    renderPoolSettings(); // 渲染奖池设置页面
    nav('pool-settings'); // 切换到奖池设置页面
});

let currentPoolIndex = state.pools.findIndex(pool => pool.enabled) || 0;

// 更新当前奖池标题
function updateCurrentPoolTitle() {
    const titleEl = document.getElementById('currentPoolTitle');
    if (titleEl) {
        const pool = state.pools[currentPoolIndex];
        titleEl.textContent = `当前奖池：${pool ? pool.name : '无'}`;
    }
}

// 切换到上一个奖池
document.getElementById('prevPoolBtn').addEventListener('click', () => {
    if (state.pools.length === 0) return;
    currentPoolIndex = (currentPoolIndex - 1 + state.pools.length) % state.pools.length;
    state.pools.forEach((pool, i) => pool.enabled = i === currentPoolIndex);
    save();
    updateCurrentPoolTitle();
});

// 切换到下一个奖池
document.getElementById('nextPoolBtn').addEventListener('click', () => {
    if (state.pools.length === 0) return;
    currentPoolIndex = (currentPoolIndex + 1) % state.pools.length;
    state.pools.forEach((pool, i) => pool.enabled = i === currentPoolIndex);
    save();
    updateCurrentPoolTitle();
});

// 初始化奖池标题
updateCurrentPoolTitle();

// =============== 自测（控制台） ===============
console.assert(consecExtraDelta(0) === 0, 'T1'); console.assert(consecExtraDelta(1) === 5, 'T2'); console.assert(consecExtraDelta(2) === 15, 'T3');
console.assert(milestoneAward(3) === 25, 'M1'); console.assert(milestoneAward(6) === 75, 'M2'); console.assert(milestoneAward(8) === 100, 'M3'); console.assert(milestoneAward(4) === 0, 'M4');
console.info('%cSelf tests passed', 'color:green');

// =============== 自定义弹窗 ===============
function showAlert(msg) {
    const alertBox = document.getElementById('customAlert');
    const alertMsg = document.getElementById('customAlertMsg');
    alertMsg.textContent = msg;
    alertBox.classList.remove('hidden');
    document.getElementById('customAlertBtn').onclick = () => {
        alertBox.classList.add('hidden');
    };
}

function showConfirm(msg, callback) {
    // 如果已存在则复用
    let dialog = document.getElementById('customConfirm');
    if (!dialog) {
        dialog = document.createElement('div');
        dialog.id = 'customConfirm';
        dialog.className = 'fixed inset-0 bg-black/30 flex items-center justify-center z-50';
        dialog.innerHTML = `
      <div class="bg-white rounded-xl p-5 shadow text-center min-w-[220px]">
        <div class="mb-3 font-semibold" id="customConfirmMsg"></div>
        <div class="flex justify-center gap-3">
          <button id="customConfirmCancel" class="border rounded px-4 py-2 bg-slate-200">取消</button>
          <button id="customConfirmOk" class="border rounded px-4 py-2 bg-amber-50">确定</button>
        </div>
      </div>
    `;
        document.body.appendChild(dialog);
    }
    document.getElementById('customConfirmMsg').textContent = msg;
    dialog.classList.remove('hidden');
    document.getElementById('customConfirmOk').onclick = function () {
        dialog.classList.add('hidden');
        callback(true);
    };
    document.getElementById('customConfirmCancel').onclick = function () {
        dialog.classList.add('hidden');
        callback(false);
    };
}

function updateDevStatus() {
    const devStatusText = $('#devStatusText');
    const devLockBtn = $('#devLockBtn');

    if (state.devUnlocked) {
        devStatusText.textContent = '已解锁开发者模式';
        devStatusText.classList.remove('text-red-600');
        devLockBtn.classList.remove('hidden'); // 显示关闭按钮
    } else {
        devStatusText.textContent = '🔒 未解锁开发者模式，以下功能不可使用。';
        devStatusText.classList.add('text-red-600');
        devLockBtn.classList.add('hidden'); // 隐藏关闭按钮
    }
}

updateDevStatus();

