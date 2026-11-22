const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;

const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.scale(dpr, dpr);

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("highScore");
const livesEl = document.getElementById("lives");
const startBtn = document.getElementById("startBtn");
const overlay = document.getElementById("overlay");
const ovTitle = document.getElementById("ovTitle");
const ovText = document.getElementById("ovText");

const C = { star: "#ffd23f", rock: "#ff4f81", mint: "#7ae7c7", paper: "#f3f1ff" };
const MAX_LIVES = 3;

let state = "idle"; 
let score, lives, combo, level, items, particles, spawnTimer, shake, invincible, lastTime;
let highScore = Number(localStorage.getItem("spaceStarHighScore")) || 0;
highScoreEl.textContent = highScore;

const player = { x: W / 2, y: H - 60, vx: 0, targetX: null };
const keys = { left: false, right: false };

const bgStars = Array.from({ length: 70 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    layer: Math.floor(Math.random() * 3)
}));

function renderLives() {
    livesEl.innerHTML = "";
    for (let i = 0; i < MAX_LIVES; i++) {
        const el = document.createElement("i");
        if (i >= lives) el.className = "lost";
        livesEl.appendChild(el);
    }
}

document.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") keys.left = true;
    if (k === "arrowright" || k === "d") keys.right = true;
    if (e.code === "Space") {
        e.preventDefault();
        if (state === "playing") pause();
        else if (state === "paused") resume();
    }
});
document.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") keys.left = false;
    if (k === "arrowright" || k === "d") keys.right = false;
});

function pointerX(e) {
    const r = canvas.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * W;
}
canvas.addEventListener("pointerdown", (e) => { player.targetX = pointerX(e); });
canvas.addEventListener("pointermove", (e) => {
    if (e.buttons || e.pointerType === "touch") player.targetX = pointerX(e);
});
canvas.addEventListener("pointerup", () => { player.targetX = null; });

function spawnItem() {
    const isStar = Math.random() > 0.3 + Math.min(level * 0.02, 0.12);
    const r = isStar ? 13 : 17 + Math.random() * 6;
    items.push({
        x: r + Math.random() * (W - r * 2),
        y: -r * 2,
        r,
        speed: 2.2 + Math.random() * 1.6 + level * 0.3,
        rot: Math.random() * 6,
        spin: (Math.random() - 0.5) * 0.08,
        type: isStar ? "star" : "rock",
        shape: Array.from({ length: 9 }, () => 0.72 + Math.random() * 0.4)
    });
}

function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3.5;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color });
    }
}

function drawStarShape(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
}

function drawBackground(dt) {
    bgStars.forEach((s) => {
        s.y += (0.3 + s.layer * 0.5) * dt;
        if (s.y > H) { s.y = -2; s.x = Math.random() * W; }
        ctx.fillStyle = s.layer === 2 ? "#c9c6f5" : "#5b62c4";
        const size = 1 + s.layer * 0.7;
        ctx.fillRect(s.x, s.y, size, size);
    });
}

function drawPlayer(t) {
    if (invincible > 0 && Math.floor(t / 80) % 2 === 0) return;
    const { x, y, vx } = player;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(vx * 0.03); 
    const flame = 10 + Math.random() * 8;
    ctx.fillStyle = C.star;
    ctx.beginPath();
    ctx.moveTo(-7, 14); ctx.lineTo(0, 14 + flame); ctx.lineTo(7, 14);
    ctx.fill();

    ctx.fillStyle = C.mint;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(22, 16); ctx.lineTo(0, 8); ctx.lineTo(-22, 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#141846";
    ctx.beginPath();
    ctx.ellipse(0, -2, 4.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawItems() {
    items.forEach((it) => {
        if (it.type === "star") {
            ctx.shadowColor = C.star;
            ctx.shadowBlur = 14;
            ctx.fillStyle = C.star;
            drawStarShape(it.x, it.y, it.r, it.rot);
            ctx.fill();
            ctx.shadowBlur = 0;
        } else {
            ctx.fillStyle = C.rock;
            ctx.beginPath();
            it.shape.forEach((m, i) => {
                const a = it.rot + (i / it.shape.length) * Math.PI * 2;
                ctx.lineTo(it.x + Math.cos(a) * it.r * m, it.y + Math.sin(a) * it.r * m);
            });
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "rgba(20,24,70,.35)";
            ctx.beginPath();
            ctx.arc(it.x + it.r * 0.2, it.y - it.r * 0.1, it.r * 0.22, 0, Math.PI * 2);
            ctx.fill();
        }
    });
}

function drawParticles() {
    particles.forEach((p) => {
        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    });
    ctx.globalAlpha = 1;
}

function drawCombo() {
    const mult = 1 + Math.min(Math.floor(combo / 5), 3);
    if (mult > 1) {
        ctx.fillStyle = C.star;
        ctx.font = "800 22px 'Baloo 2', sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`x${mult}`, 16, 34);
    }
}

function update(dt) {
    let dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (player.targetX !== null) {
        player.vx = Math.max(-9, Math.min(9, (player.targetX - player.x) * 0.2));
    } else {
        player.vx += (dir * 7 - player.vx) * 0.22 * dt;
    }
    player.x = Math.max(26, Math.min(W - 26, player.x + player.vx * dt));

    level = Math.floor(score / 100);
    spawnTimer += dt;
    if (spawnTimer > Math.max(24, 52 - level * 4)) { spawnItem(); spawnTimer = 0; }

    if (invincible > 0) invincible -= dt * 16.7;
    if (shake > 0) shake -= dt;

    for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.speed * dt;
        it.rot += it.spin * dt;

        const dx = Math.abs(it.x - player.x), dy = it.y - player.y;
        const hit = dx < 20 + it.r * 0.8 && dy > -22 - it.r * 0.8 && dy < 14 + it.r * 0.8;

        if (hit) {
            if (it.type === "star") {
                combo++;
                score += 10 * (1 + Math.min(Math.floor(combo / 5), 3));
                scoreEl.textContent = score;
                burst(it.x, it.y, C.star, 10);
                if (score > highScore) {
                    highScore = score;
                    highScoreEl.textContent = highScore;
                    localStorage.setItem("spaceStarHighScore", highScore);
                }
            } else if (invincible <= 0) {
                lives--;
                combo = 0;
                shake = 12;
                invincible = 1200;
                renderLives();
                burst(it.x, it.y, C.rock, 18);
            }
            items.splice(i, 1);
        } else if (it.y - it.r > H) {
            if (it.type === "star") combo = 0;
            items.splice(i, 1);
        }
    }

    particles.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= 0.03 * dt; });
    particles = particles.filter((p) => p.life > 0);

    if (lives <= 0) gameOver();
}

function loop(t) {
    if (state !== "playing") return;
    const dt = Math.min((t - lastTime) / 16.67, 3);
    lastTime = t;

    update(dt);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawBackground(dt);
    drawItems();
    drawParticles();
    drawPlayer(t);
    ctx.restore();
    drawCombo();

    requestAnimationFrame(loop);
}

function showOverlay(title, text, btn) {
    ovTitle.textContent = title;
    ovText.textContent = text;
    startBtn.textContent = btn;
    overlay.classList.remove("hidden");
}

function startGame() {
    score = 0; lives = MAX_LIVES; combo = 0; level = 0;
    items = []; particles = []; spawnTimer = 0; shake = 0; invincible = 0;
    player.x = W / 2; player.vx = 0; player.targetX = null;
    scoreEl.textContent = 0;
    renderLives();
    overlay.classList.add("hidden");
    state = "playing";
    lastTime = performance.now();
    requestAnimationFrame(loop);
}

function pause() {
    state = "paused";
    showOverlay("Tạm dừng", "Nhấn Dấu cách hoặc nút bên dưới để chơi tiếp.", "Chơi tiếp");
}

function resume() {
    overlay.classList.add("hidden");
    state = "playing";
    lastTime = performance.now();
    requestAnimationFrame(loop);
}

function gameOver() {
    state = "over";
    const isRecord = score > 0 && score >= highScore;
    showOverlay(
        isRecord ? "Kỷ lục mới!" : "Hết mạng rồi",
        `Bạn hứng được ${score} điểm${isRecord ? "." : `, kỷ lục hiện tại là ${highScore}.`}`,
        "Chơi lại"
    );
}

startBtn.addEventListener("click", () => (state === "paused" ? resume() : startGame()));

lives = MAX_LIVES; items = []; particles = []; combo = 0;
renderLives();
(function idle(t) {
    if (state === "playing") return;
    if (state === "idle") {
        ctx.clearRect(0, 0, W, H);
        drawBackground(1);
        drawPlayer(t);
        requestAnimationFrame(idle);
    }
})(0);
