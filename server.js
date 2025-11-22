const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const rooms = {};

io.on('connection', (socket) => {
    // 这里不打印连接日志，只打印入房日志，保持干净

    // --- 1. 加入房间 ---
    socket.on('join_room', (roomId) => {
        const room = io.sockets.adapter.rooms.get(roomId);
        const size = room ? room.size : 0;

        if (size >= 2) {
            socket.emit('room_full', '房间已满');
            return;
        }

        socket.join(roomId);

        if (!rooms[roomId]) {
            rooms[roomId] = { players: [], moves: {}, scores: {} };
        }

        if (!rooms[roomId].players.includes(socket.id)) {
            rooms[roomId].players.push(socket.id);
            if (rooms[roomId].scores[socket.id] === undefined) {
                rooms[roomId].scores[socket.id] = 0;
            }
        }

        // ★★★ 只保留这一条进入日志 ★★★
        console.log(`[+] 玩家 ${socket.id} 进入房间 ${roomId}`);

        io.to(roomId).emit('player_status', { count: size + 1 });

        if (size + 1 === 2) {
            io.to(roomId).emit('game_ready');
        }
    });

    // --- 2. 游戏逻辑 (不打印日志) ---
    socket.on('make_move', ({ roomId, move }) => {
        const roomData = rooms[roomId];
        if (!roomData) return;

        roomData.moves[socket.id] = move;
        
        const playerIds = roomData.players;
        if (playerIds.length === 2) {
            const p1 = playerIds[0];
            const p2 = playerIds[1];
            
            if (roomData.moves[p1] && roomData.moves[p2]) {
                const result = determineWinner(p1, roomData.moves[p1], p2, roomData.moves[p2]);
                if (result.winner !== 'draw') roomData.scores[result.winner] += 1;
                result.scores = roomData.scores;
                io.to(roomId).emit('game_over', result);
                roomData.moves = {};
            } else {
                socket.to(roomId).emit('opponent_moved');
            }
        }
    });

    // --- 3. 新增：表情转发 ---
    socket.on('send_emoji', ({ roomId, emoji }) => {
        // 直接转发给房间里的其他人 (socket.to 不发给自己，io.to 发给所有人)
        // 这里我们要发给所有人，这样自己也能看到动画反馈
        io.to(roomId).emit('receive_emoji', { senderId: socket.id, emoji: emoji });
    });

    // --- 4. 断开连接 ---
    socket.on('disconnect', () => {
        for (const rId in rooms) {
            const room = rooms[rId];
            if (room.players.includes(socket.id)) {
                // ★★★ 只保留这一条退出日志 ★★★
                console.log(`[-] 玩家 ${socket.id} 退出房间 ${rId}`);
                
                room.players = room.players.filter(id => id !== socket.id);
                io.to(rId).emit('player_status', { count: room.players.length });
                
                if (room.players.length === 0) {
                    delete rooms[rId];
                }
                break;
            }
        }
    });
});

function determineWinner(p1, m1, p2, m2) {
    let result = { moves: { [p1]: m1, [p2]: m2 }, winner: null };
    if (m1 === m2) result.winner = 'draw';
    else if ((m1 === 'rock' && m2 === 'scissors') || (m1 === 'scissors' && m2 === 'paper') || (m1 === 'paper' && m2 === 'rock')) result.winner = p1;
    else result.winner = p2;
    return result;
}

// 使用 process.env.PORT (云平台分配的端口)，如果本地运行则用 3000
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`>>> 服务器已启动，监听端口: ${PORT} <<<`);
});