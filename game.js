const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const joystickZone = document.getElementById('joystickZone');

// Resize canvas to fill screen
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// DOM Elements for UI
const xpBar = document.getElementById('xpBar');
const levelText = document.getElementById('levelText');
const killCount = document.getElementById('killCount');
const timeText = document.getElementById('timeText');
const levelUpModal = document.getElementById('levelUpModal');
const upgradesContainer = document.getElementById('upgradesContainer');
const gameOverModal = document.getElementById('gameOverModal');
const finalScore = document.getElementById('finalScore');
const restartBtn = document.getElementById('restartBtn');

// Game State
const state = {
    isRunning: true,
    lastTime: 0,
    camera: { x: 0, y: 0 },
    gameTime: 0,
    kills: 0,
    level: 1,
    xp: 0,
    xpToNext: 10,
    enemies: [],
    projectiles: [],
    gems: [],
    particles: [],
    damageTexts: [],
    enemySpawnTimer: 0,
    enemySpawnRate: 1.5, // seconds
    shootTimer: 0
};

// Player Entity
const player = {
    x: 0,
    y: 0,
    radius: 15,
    speed: 150, // pixels per second
    vx: 0,
    vy: 0,
    color: '#3498db',
    hp: 100,
    maxHp: 100,

    // Stats that can be upgraded
    damage: 10,
    shootRate: 1.0, // seconds between shots
    projSpeed: 300,
    pickupRadius: 50
};

// Virtual Joystick State
const joystick = {
    active: false,
    id: null,
    originX: 0,
    originY: 0,
    x: 0,
    y: 0,
    maxRadius: 50
};

// Touch Events for Joystick
joystickZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (!joystick.active) {
            joystick.active = true;
            joystick.id = touch.identifier;
            joystick.originX = touch.clientX;
            joystick.originY = touch.clientY;
            joystick.x = touch.clientX;
            joystick.y = touch.clientY;
            updatePlayerVelocity();
            break;
        }
    }
}, { passive: false });

joystickZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!joystick.active) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === joystick.id) {
            joystick.x = touch.clientX;
            joystick.y = touch.clientY;
            updatePlayerVelocity();
            break;
        }
    }
}, { passive: false });

const handleTouchEnd = (e) => {
    e.preventDefault();
    if (!joystick.active) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === joystick.id) {
            joystick.active = false;
            joystick.id = null;
            player.vx = 0;
            player.vy = 0;
            break;
        }
    }
};

joystickZone.addEventListener('touchend', handleTouchEnd, { passive: false });
joystickZone.addEventListener('touchcancel', handleTouchEnd, { passive: false });

function updatePlayerVelocity() {
    let dx = joystick.x - joystick.originX;
    let dy = joystick.y - joystick.originY;
    const distance = Math.hypot(dx, dy);
    
    if (distance > joystick.maxRadius) {
        dx = (dx / distance) * joystick.maxRadius;
        dy = (dy / distance) * joystick.maxRadius;
    }
    
    // Normalize and apply speed based on input magnitude
    const magnitude = Math.min(distance / joystick.maxRadius, 1);

    if (distance > 0) {
        player.vx = (dx / distance) * magnitude;
        player.vy = (dy / distance) * magnitude;
    } else {
        player.vx = 0;
        player.vy = 0;
    }
}

// Draw Joystick (UI Layer)
function drawJoystick() {
    if (!joystick.active) return;
    
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset transform for UI
    
    // Base
    ctx.beginPath();
    ctx.arc(joystick.originX, joystick.originY, joystick.maxRadius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.stroke();

    // Stick
    let dx = joystick.x - joystick.originX;
    let dy = joystick.y - joystick.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > joystick.maxRadius) {
        dx = (dx / dist) * joystick.maxRadius;
        dy = (dy / dist) * joystick.maxRadius;
    }
    
    ctx.beginPath();
    ctx.arc(joystick.originX + dx, joystick.originY + dy, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fill();

    ctx.restore();
}

// --- Mechanics ---

function spawnEnemy() {
    const angle = Math.random() * Math.PI * 2;
    // Spawn just outside the screen
    const spawnDist = Math.max(canvas.width, canvas.height) / 2 + 50;
    const ex = player.x + Math.cos(angle) * spawnDist;
    const ey = player.y + Math.sin(angle) * spawnDist;
    
    // Scale enemy HP with time
    const hpMultiplier = 1 + (state.gameTime / 60);

    state.enemies.push({
        x: ex,
        y: ey,
        radius: 12,
        speed: 80 + Math.random() * 20,
        hp: 20 * hpMultiplier,
        maxHp: 20 * hpMultiplier,
        color: '#e74c3c'
    });
}

function shoot() {
    if (state.enemies.length === 0) return;

    // Find nearest enemy
    let nearest = null;
    let minDist = Infinity;

    for (const e of state.enemies) {
        const dist = Math.hypot(e.x - player.x, e.y - player.y);
        if (dist < minDist) {
            minDist = dist;
            nearest = e;
        }
    }

    if (nearest && minDist < Math.max(canvas.width, canvas.height)) {
        const dx = nearest.x - player.x;
        const dy = nearest.y - player.y;
        const angle = Math.atan2(dy, dx);
        
        state.projectiles.push({
            x: player.x,
            y: player.y,
            vx: Math.cos(angle),
            vy: Math.sin(angle),
            speed: player.projSpeed,
            damage: player.damage,
            radius: 5,
            life: 2.0 // seconds
        });
    }
}

function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 100 + 50;
        state.particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: Math.random() * 0.3 + 0.2, // seconds
            maxLife: 0.5,
            color: color,
            radius: Math.random() * 3 + 1
        });
    }
}

function spawnDamageText(x, y, amount) {
    state.damageTexts.push({
        x: x,
        y: y,
        text: amount.toString(),
        life: 0.5,
        maxLife: 0.5,
        vy: -50 // move up
    });
}

function dropGem(x, y) {
    state.gems.push({
        x: x,
        y: y,
        radius: 6,
        xp: 5, // base xp
        color: '#2ecc71',
        isBeingCollected: false
    });
}

function updateUI() {
    xpBar.style.width = `${(state.xp / state.xpToNext) * 100}%`;
    levelText.innerText = `Lv. ${state.level}`;
    killCount.innerText = `💀 ${state.kills}`;
    
    const minutes = Math.floor(state.gameTime / 60);
    const seconds = Math.floor(state.gameTime % 60);
    timeText.innerText = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function levelUp() {
    state.isRunning = false; // Pause game
    state.level++;
    state.xp -= state.xpToNext;
    state.xpToNext = Math.floor(state.xpToNext * 1.5);
    
    // Show modal
    levelUpModal.classList.remove('hidden');
    upgradesContainer.innerHTML = '';
    
    const options = [
        { name: "More Damage", desc: "+5 Damage", apply: () => player.damage += 5 },
        { name: "Faster Fire", desc: "-0.1s Reload", apply: () => player.shootRate = Math.max(0.2, player.shootRate - 0.1) },
        { name: "Run Speed", desc: "+20 Speed", apply: () => player.speed += 20 },
        { name: "Magnet", desc: "+30 Pickup Range", apply: () => player.pickupRadius += 30 },
        { name: "Heal", desc: "Restore 50 HP", apply: () => player.hp = Math.min(player.maxHp, player.hp + 50) }
    ];
    
    // Pick 3 random options
    const shuffled = options.sort(() => 0.5 - Math.random());
    const choices = shuffled.slice(0, 3);
    
    choices.forEach(choice => {
        const card = document.createElement('div');
        card.className = 'upgrade-card';
        card.innerHTML = `<h3>${choice.name}</h3><p>${choice.desc}</p>`;
        card.onclick = () => {
            choice.apply();
            levelUpModal.classList.add('hidden');
            updateUI();
            state.isRunning = true;
            state.lastTime = performance.now(); // reset time to avoid huge dt spike
        };
        upgradesContainer.appendChild(card);
    });
}

function gameOver() {
    state.isRunning = false;
    gameOverModal.classList.remove('hidden');

    const minutes = Math.floor(state.gameTime / 60);
    const seconds = Math.floor(state.gameTime % 60);
    finalScore.innerHTML = `Level: ${state.level}<br>Kills: ${state.kills}<br>Time: ${minutes}:${seconds.toString().padStart(2, '0')}`;
}

restartBtn.onclick = () => {
    // Reset everything
    state.gameTime = 0;
    state.kills = 0;
    state.level = 1;
    state.xp = 0;
    state.xpToNext = 10;
    state.enemies = [];
    state.projectiles = [];
    state.gems = [];
    state.enemySpawnTimer = 0;
    state.shootTimer = 0;

    player.x = 0;
    player.y = 0;
    player.hp = 100;
    player.damage = 10;
    player.shootRate = 1.0;
    player.speed = 150;
    player.pickupRadius = 50;

    gameOverModal.classList.add('hidden');
    updateUI();

    state.isRunning = true;
    state.lastTime = performance.now();
};

// Background Grid
function drawGrid() {
    const gridSize = 50;
    const offsetX = state.camera.x % gridSize;
    const offsetY = state.camera.y % gridSize;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = -offsetX; x < canvas.width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
    }
    for (let y = -offsetY; y < canvas.height; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();
}

// Game Loop
function update(dt) {
    if (!state.isRunning) return;
    
    state.gameTime += dt;

    // Update player position
    player.x += player.vx * player.speed * dt;
    player.y += player.vy * player.speed * dt;

    // Update camera to follow player
    state.camera.x = player.x - canvas.width / 2;
    state.camera.y = player.y - canvas.height / 2;

    // Shooting logic
    state.shootTimer -= dt;
    if (state.shootTimer <= 0) {
        shoot();
        state.shootTimer = player.shootRate;
    }
    
    // Projectiles
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
        const p = state.projectiles[i];
        p.x += p.vx * p.speed * dt;
        p.y += p.vy * p.speed * dt;
        p.life -= dt;
        
        if (p.life <= 0) {
            state.projectiles.splice(i, 1);
        }
    }

    // Spawning
    state.enemySpawnTimer -= dt;
    // Increase spawn rate slightly over time
    const currentSpawnRate = Math.max(0.2, state.enemySpawnRate - (state.gameTime / 300));
    if (state.enemySpawnTimer <= 0) {
        spawnEnemy();
        state.enemySpawnTimer = currentSpawnRate;
    }

    // Enemies and Collisions
    for (let i = state.enemies.length - 1; i >= 0; i--) {
        const e = state.enemies[i];
        
        // Move towards player
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const dist = Math.hypot(dx, dy);
        
        if (dist > 0) {
            e.x += (dx / dist) * e.speed * dt;
            e.y += (dy / dist) * e.speed * dt;
        }
        
        // Check collision with player
        if (dist < player.radius + e.radius) {
            player.hp -= 10 * dt; // Take damage per second while touching
            if (player.hp <= 0) {
                gameOver();
                return;
            }
        }
        
        // Check collision with projectiles
        for (let j = state.projectiles.length - 1; j >= 0; j--) {
            const p = state.projectiles[j];
            const pDist = Math.hypot(e.x - p.x, e.y - p.y);

            if (pDist < e.radius + p.radius) {
                e.hp -= p.damage;
                spawnDamageText(e.x, e.y - e.radius, p.damage);
                spawnParticles(p.x, p.y, '#f1c40f', 5); // hit spark
                state.projectiles.splice(j, 1);

                if (e.hp <= 0) {
                    spawnParticles(e.x, e.y, e.color, 15); // death explosion
                    dropGem(e.x, e.y);
                    state.enemies.splice(i, 1);
                    state.kills++;
                    break; // Enemy dead, move to next
                }
            }
        }
    }
    
    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) state.particles.splice(i, 1);
    }
    
    // Damage Texts
    for (let i = state.damageTexts.length - 1; i >= 0; i--) {
        const t = state.damageTexts[i];
        t.y += t.vy * dt;
        t.life -= dt;
        if (t.life <= 0) state.damageTexts.splice(i, 1);
    }

    // Gems collection
    for (let i = state.gems.length - 1; i >= 0; i--) {
        const g = state.gems[i];
        const dist = Math.hypot(player.x - g.x, player.y - g.y);
        
        if (dist < player.pickupRadius) {
            g.isBeingCollected = true;
        }

        if (g.isBeingCollected) {
            const dx = player.x - g.x;
            const dy = player.y - g.y;
            const moveSpeed = 400 * dt;

            if (dist < player.radius) {
                state.xp += g.xp;
                state.gems.splice(i, 1);
                if (state.xp >= state.xpToNext) {
                    levelUp();
                }
            } else {
                g.x += (dx / dist) * moveSpeed;
                g.y += (dy / dist) * moveSpeed;
            }
        }
    }
    
    updateUI();
}

function draw() {
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    drawGrid();
    
    ctx.save();
    // Apply camera transform
    ctx.translate(-state.camera.x, -state.camera.y);
    
    // --- Canvas Glow Effects ---
    ctx.shadowBlur = 10;

    // Draw Gems
    ctx.shadowColor = '#2ecc71';
    for (const g of state.gems) {
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2);
        ctx.fillStyle = g.color;
        ctx.fill();
        ctx.strokeStyle = '#27ae60';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    
    // Draw Enemies
    ctx.shadowColor = '#c0392b';
    for (const e of state.enemies) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        ctx.fillStyle = e.color;
        ctx.fill();
        ctx.strokeStyle = '#c0392b';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    // Draw Projectiles
    ctx.shadowColor = '#f1c40f';
    for (const p of state.projectiles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#f1c40f';
        ctx.fill();
    }

    // Draw Particles
    for (const p of state.particles) {
        ctx.shadowColor = p.color;
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // Draw Damage Texts
    ctx.shadowBlur = 0; // Turn off glow for text
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    for (const t of state.damageTexts) {
        ctx.globalAlpha = t.life / t.maxLife;
        ctx.fillStyle = 'white';
        ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1.0;

    // Draw Player
    ctx.shadowBlur = 15;
    ctx.shadowColor = player.color;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.fillStyle = player.color;
    ctx.fill();
    ctx.strokeStyle = '#2980b9';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw Player HP Bar
    const hpRatio = player.hp / player.maxHp;
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(player.x - 15, player.y + 20, 30, 4);
    ctx.fillStyle = '#2ecc71';
    ctx.fillRect(player.x - 15, player.y + 20, 30 * hpRatio, 4);

    // Reset shadow for UI
    ctx.shadowBlur = 0;

    // Draw Pickup Radius (Debug/Visualizer)
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.pickupRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();

    // Draw UI elements on top
    drawJoystick();
}

function gameLoop(timestamp) {
    const dt = (timestamp - state.lastTime) / 1000;
    state.lastTime = timestamp;
    
    // Cap delta time to prevent huge jumps on lag/tab switch
    if (dt < 0.1) {
        update(dt);
        draw();
    }

    requestAnimationFrame(gameLoop);
}

// Start Game
requestAnimationFrame((timestamp) => {
    state.lastTime = timestamp;
    gameLoop(timestamp);
});