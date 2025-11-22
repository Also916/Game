// public/game.js

const socket = io();
const PROJECTILES = ['💩', '💣', '🌹'];

const IMPACT_CONFIG = {
    '🌹': { face: '🥰', effect: '♥️', type: 'heart' },
    '💣': { face: '🤯', effect: '💥', type: 'boom' },
    '💩': { face: '🤢', effect: '☁️', type: 'cloud' }
};

const BUBBLE_ANIM_MAP = {
    '😂': 'anim-bounce',
    '😭': 'anim-wobble',
    '😡': 'anim-pulse',
    '🤔': 'anim-pulse',
    '🤪': 'anim-spin',
    '😎': 'anim-bounce'
};

// --- 基础逻辑 (保持不变) ---
const urlParams = new URLSearchParams(window.location.search);
let roomId = urlParams.get('room');
if (!roomId) {
    roomId = Math.random().toString(36).substring(7);
    window.history.pushState({}, '', `?room=${roomId}`);
    updateStatus("房间已建");
} else { updateStatus("加入中..."); }

socket.on('connect', () => socket.emit('join_room', roomId));
socket.on('room_full', (msg) => { alert(msg); updateStatus("房间满"); });
socket.on('player_status', (data) => {
    if (data.count === 1) updateStatus("等待对手...⏳");
    else updateStatus("对手已就位!");
});
socket.on('game_ready', () => resetBoard());
socket.on('opponent_moved', () => { updateStatus("对手已出拳!⏰️"); setOpponentIcon('❓'); });

socket.on('game_over', (data) => {
    const myId = socket.id;
    const opponentId = Object.keys(data.moves).find(id => id !== myId);
    const myMove = data.moves[myId];
    const opMove = data.moves[opponentId];
    const map = { 'rock': '👊', 'scissors': '✌️', 'paper': '🖐️' };

    document.getElementById('my-score').innerText = data.scores[myId] || 0;
    document.getElementById('op-score').innerText = data.scores[opponentId] || 0;
    document.getElementById('my-display').innerText = map[myMove];
    document.getElementById('my-display').style.display = 'block';
    document.getElementById('my-controls').classList.add('hidden');
    setOpponentIcon(map[opMove]);

    let statusText = ""; let color = "";
    document.getElementById('op-avatar').className = 'big-icon';
    document.getElementById('my-display').className = 'my-result-display';

    if (data.winner === 'draw') {
        statusText = "🤝 平 局"; color = "#ccc";
    } else if (data.winner === myId) {
        statusText = "🎉 YOU WIN!"; color = "#4caf50";
        document.getElementById('my-display').classList.add('winner-anim');
        document.getElementById('op-avatar').classList.add('loser-anim');
    } else {
        statusText = "😭 YOU LOSE"; color = "#f44336";
        document.getElementById('op-avatar').classList.add('winner-anim');
        document.getElementById('my-display').classList.add('loser-anim');
    }
    document.getElementById('main-status').innerHTML = `<span style="color:${color};font-size:24px;">${statusText}</span><br><span style="font-size:12px;">点任意处继续</span>`;
    document.body.onclick = () => { if(data.moves) { resetBoard(); data.moves = null; document.body.onclick = null; } };
});

// --- 表情特效系统 ---

socket.on('receive_emoji', (data) => {
    const isMe = (data.senderId === socket.id);
    const emoji = data.emoji;
    if (PROJECTILES.includes(emoji)) handleParabola(emoji, isMe);
    else handleBubble(emoji, isMe);
});

// 1. 皇室战争风格气泡 (更新版)
function handleBubble(emoji, isMe) {
    const anchorId = isMe ? 'my-bubble-anchor' : 'op-bubble-anchor';
    const anchor = document.getElementById(anchorId);
    
    const bubble = document.createElement('div');
    // 关键修改：添加 bubble-self 或 bubble-enemy 类，以便 CSS 区分边框颜色
    bubble.className = `emote-bubble bubble-right ${isMe ? 'bubble-self' : 'bubble-enemy'}`;

    const content = document.createElement('div');
    content.innerText = emoji;
    content.className = 'emote-content';
    
    const animClass = BUBBLE_ANIM_MAP[emoji] || 'anim-bounce';
    content.classList.add(animClass);

    bubble.appendChild(content);
    anchor.appendChild(bubble);

    setTimeout(() => {
        bubble.style.transition = "opacity 0.3s, transform 0.3s";
        bubble.style.opacity = "0";
        bubble.style.transform = "scale(0.5)";
        setTimeout(() => bubble.remove(), 300);
    }, 1500);
}


// 2. 抛物线投射 (关键动画逻辑)
function handleParabola(emoji, isMe) {
    const myAvatar = document.getElementById('my-avatar');
    const opAvatar = document.getElementById('op-avatar');
    const startEl = isMe ? myAvatar : opAvatar;
    const endEl = isMe ? opAvatar : myAvatar;

    const sRect = startEl.getBoundingClientRect();
    const eRect = endEl.getBoundingClientRect();

    const startX = sRect.left + sRect.width / 2;
    const startY = sRect.top + sRect.height / 2;
    const endX = eRect.left + eRect.width / 2;
    const endY = eRect.top + eRect.height / 2;

    // [修改指南] 投射物的大小变化 (透视效果)
    // 从 1.0 变大到 2.5 (扔向远处) / 从 2.5 变小到 1.0 (砸向近处)
    let startScale = isMe ? 1.0 : 2.5;
    let endScale = isMe ? 2.5 : 1.0;

    const flyEl = document.createElement('div');
    flyEl.innerText = emoji;
    flyEl.className = 'projectile-emoji';
    flyEl.style.fontSize = '40px'; // [修改指南] 飞行物的基本大小
    flyEl.style.left = '0px';
    flyEl.style.top = '0px';
    flyEl.style.transform = `translate(-100px, -100px)`;

    document.body.appendChild(flyEl);

    // [修改指南] 飞行总时间 (毫秒)。数值越小，飞得越快
    const duration = 550; 
    const startTime = performance.now();

    // [修改指南] 抛物线的高度 (张力)
    // 这里的 - 250 表示向上偏移 250px。数值越大，抛得越高
    const controlX = (startX + endX) / 2;
    const controlY = Math.min(startY, endY) - 350; 

    function animate(time) {
        const elapsed = time - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const t = progress; 
        const invT = 1 - t;

        // 贝塞尔曲线公式 (控制轨迹)
        const x = (invT * invT * startX) + (2 * invT * t * controlX) + (t * t * endX);
        const y = (invT * invT * startY) + (2 * invT * t * controlY) + (t * t * endY);
        
        const currentScale = startScale + (endScale - startScale) * t;

        // [修改指南] 旋转效果。720代表飞的过程中转两圈 (360 * 2)
        let rotate = (emoji === '💣') ? t * 720 : 0;

        flyEl.style.transform = `translate(${x - 20}px, ${y - 20}px) scale(${currentScale}) rotate(${rotate}deg)`;

        if (progress < 1) {
            requestAnimationFrame(animate);
        } else {
            flyEl.remove();
            triggerImpact(isMe, emoji, endX, endY);
        }
    }
    requestAnimationFrame(animate);
}

// 3. 击中反馈
function triggerImpact(senderIsMe, emoji, x, y) {
    const targetEl = document.getElementById(senderIsMe ? 'op-avatar' : 'my-avatar');
    const config = IMPACT_CONFIG[emoji];

    targetEl.classList.remove('shake-anim');
    void targetEl.offsetWidth;
    targetEl.classList.add('shake-anim');

    const originalFace = targetEl.innerText;
    targetEl.innerText = config.face;
    
    // [修改指南] 变脸持续时间 (1500ms = 1.5秒)
    setTimeout(() => {
        if (targetEl.innerText === config.face) targetEl.innerText = originalFace;
    }, 1100);

    createParticles(x, y, config);
}

function createParticles(x, y, config) {
    // [修改指南] 粒子数量
    // 爱心: 6个, 云: 5个, 爆炸: 1个
    let count = (config.type === 'heart') ? 6 : (config.type === 'cloud') ? 5 : 1;
    
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.innerText = config.effect;
        p.className = 'particle';
        
        // [修改指南] 粒子随机散开的范围 (60px)
        const dx = (Math.random() - 0.5) * 60;
        const dy = (Math.random() - 0.5) * 60;
        p.style.left = (x + dx) + 'px';
        p.style.top = (y + dy) + 'px';
        
        // [修改指南] 粒子的大小范围 (40px ~ 60px)
        p.style.fontSize = (Math.random() * 20 + 40) + 'px';

        if (config.type === 'boom') {
            p.classList.add('particle-boom');
            p.style.fontSize = '100px'; // 爆炸符号的初始大小
            p.style.left = x + 'px'; 
            p.style.top = y + 'px';
        } else if (config.type === 'cloud') {
            p.classList.add('particle-cloud');
        }
        
        document.body.appendChild(p);
        
        // [修改指南] 粒子消失清理时间 (2000ms = 2秒)
        setTimeout(() => p.remove(), 2000);
    }
}

// --- 辅助函数 ---

// public/game.js

// ... 上面代码不变 ...

// 新增变量：记录当前待确认的选择 (null 代表没选)
let pendingMove = null;

function sendMove(move) {
    // 1. 如果用户点击的是当前已经预选的按钮 -> 确认发送
    if (pendingMove === move) {
        // 发送给服务器
        const map = { 'rock': '👊', 'scissors': '✌️', 'paper': '🖐️' };
        socket.emit('make_move', { roomId, move });
        
        // UI 变更：隐藏按钮，显示结果
        document.getElementById('my-controls').classList.add('hidden');
        document.getElementById('my-display').innerText = map[move];
        document.getElementById('my-display').style.display = 'block';
        updateStatus("等待对手...");
        
        // 重置状态，方便下一局
        clearSelectionState();
        return;
    }

    // 2. 如果是第一次点击，或者切换了选择 -> 进入预选状态
    pendingMove = move;
    updateSelectionVisuals(move);
    
    // 提示用户再次点击
    const mapName = { 'rock': '石头', 'scissors': '剪刀', 'paper': '布' };
    updateStatus(`再次点击${mapName[move]}确认`);
}

// 更新视觉状态 (添加 CSS 类)
function updateSelectionVisuals(move) {
    const controls = document.getElementById('my-controls');
    const btns = controls.querySelectorAll('.btn-move');
    
    // 1. 给容器添加基础状态类
    controls.classList.add('selecting');
    
    // 2. 移除旧的方向类，添加新的方向类 (用于触发位移 CSS)
    controls.classList.remove('sel-rock', 'sel-scissors', 'sel-paper');
    controls.classList.add(`sel-${move}`); // 比如 sel-rock

    // 3. 标记哪个按钮是被选中的
    // 映射：rock是第0个，scissors是第1个，paper是第2个
    const indexMap = { 'rock': 0, 'scissors': 1, 'paper': 2 };
    const selectedIndex = indexMap[move];

    btns.forEach((btn, index) => {
        if (index === selectedIndex) {
            btn.classList.add('selected');
        } else {
            btn.classList.remove('selected');
        }
    });
}

// 清理状态 (下一局开始时调用)
function clearSelectionState() {
    pendingMove = null;
    const controls = document.getElementById('my-controls');
    if(controls) {
        controls.classList.remove('selecting', 'sel-rock', 'sel-scissors', 'sel-paper');
        controls.querySelectorAll('.btn-move').forEach(btn => btn.classList.remove('selected'));
    }
}

// 在 resetBoard 中也要调用清理
function resetBoard() {
    updateStatus("请出拳！🔥");
    setOpponentIcon('🐼'); 
    document.getElementById('op-avatar').className = 'big-icon';
    document.getElementById('my-display').style.display = 'none';
    document.getElementById('my-display').className = 'my-result-display';
    
    document.getElementById('my-controls').classList.remove('hidden');
    
    // ★★★ 关键：新局开始，重置所有按钮位置和状态 ★★★
    clearSelectionState();
    
    document.getElementById('my-avatar').innerText = '🐹';
}

// ... 下面代码不变 ...

function resetBoard() {
    updateStatus("请出拳！🔥");
    setOpponentIcon('🐼'); 
    document.getElementById('op-avatar').className = 'big-icon';
    document.getElementById('my-display').style.display = 'none';
    document.getElementById('my-display').className = 'my-result-display';
    document.getElementById('my-controls').classList.remove('hidden');
    document.getElementById('my-avatar').innerText = '🐹';
}

function updateStatus(text) { document.getElementById('main-status').innerHTML = text; }
function setOpponentIcon(icon) { document.getElementById('op-avatar').innerText = icon; }

// ★★★ 新的聊天切换逻辑 ★★★
function toggleChat() {
    const widget = document.getElementById('chat-widget');
    // 切换 CSS 类名，让 CSS 处理所有动画
    widget.classList.toggle('active');
}

// ★★★ 点击表情后逻辑 ★★★
function sendEmoji(emoji) {
    socket.emit('send_emoji', { roomId, emoji });
    
    // 发送完表情后，移除 active 类，盒子会自动“缩”回成圆形按钮
    const widget = document.getElementById('chat-widget');
    widget.classList.remove('active');
}

// 点击屏幕其他地方关闭菜单 (可选优化体验)
document.addEventListener('click', (e) => {
    const widget = document.getElementById('chat-widget');
    // 如果点击的不是 widget 内部，且 widget 是打开的
    if (!widget.contains(e.target) && widget.classList.contains('active')) {
        widget.classList.remove('active');
    }
});