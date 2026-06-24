// ============ 经典赛车游戏 - 红白机风格（增强版） ============

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// DOM 元素
const startScreen = document.getElementById('startScreen');
const gameScreen = document.getElementById('gameScreen');
const overScreen = document.getElementById('overScreen');
const aboutScreen = document.getElementById('aboutScreen');
const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('highScore');
const speedEl = document.getElementById('speed');
const startHighScoreEl = document.getElementById('startHighScore');
const finalScoreEl = document.getElementById('finalScore');
const newRecordEl = document.getElementById('newRecord');
const mobileControls = document.getElementById('mobileControls');
const ammoEl = document.getElementById('ammo');
const boostEl = document.getElementById('boost');
const ammoBarEl = document.getElementById('ammoBar');
const boostBarEl = document.getElementById('boostBar');
const boostOverlay = document.getElementById('boostOverlay');

// 检测移动设备
const isMobile = /Android|iPhone|iPad|iPod|webOS/i.test(navigator.userAgent);
if (isMobile) {
  mobileControls.style.display = 'flex';
}

// 游戏常量
const CANVAS_W = 320;
const CANVAS_H = 480;
const ROAD_LEFT = 60;
const ROAD_RIGHT = 260;
const ROAD_WIDTH = ROAD_RIGHT - ROAD_LEFT;
const LANE_COUNT = 3;
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;
const CAR_W = 32;
const CAR_H = 48;
const PLAYER_W = 30;
const PLAYER_H = 48;

// 游戏状态
let gameState = 'start'; // start | playing | over
let score = 0;
let highScore = 0;
let speed = 1;
let roadOffset = 0;
let playerX = CANVAS_W / 2 - PLAYER_W / 2;
let playerY = CANVAS_H - 90;
let cars = [];
let bullets = [];
let frameCount = 0;
let animationId = null;
let keys = {};
let baseSpawnRate = 90;
let spawnTimer = 0;

// 射击系统
let ammo = 5;
const MAX_AMMO = 5;
let ammoRecharge = 0;
const AMMO_RECHARGE_TIME = 120; // 2秒回一发子弹

// 氮气加速系统
let boostEnergy = 100;
const MAX_BOOST = 100;
let isBoosting = false;
let boostCooldown = 0;
const BOOST_DURATION = 90;    // 1.5秒加速
const BOOST_COOLDOWN = 180;   // 3秒冷却
let boostRecharge = 0;

// 加载最高分
try {
  const saved = localStorage.getItem('racingHighScore');
  if (saved) highScore = parseInt(saved, 10);
} catch (e) {}

// ============ 颜色方案（红白机复古风） ============
const COLORS = {
  road: '#424242',
  roadLine: '#c0c0c0',
  roadEdge: '#ffffff',
  grass: '#2d8b2d',
  grassLight: '#3da33d',
  carBody: ['#e74c3c', '#3498db', '#f39c12', '#9b59b6', '#1abc9c', '#e67e22'],
  carWindow: '#2c3e50',
  carWheel: '#1a1a1a',
  playerBody: '#f1c40f',
  playerStripe: '#e74c3c',
  playerWindow: '#2c3e50',
  hudBg: 'rgba(0,0,0,0.7)',
  text: '#ffffff',
  dangerFlash: 'rgba(255,0,0,0.3)',
};

// ============ 敌车生成 ============
function spawnCar() {
  let lane = Math.floor(Math.random() * LANE_COUNT);
  lane = ensureSpawnSafe(lane);
  // 敌车在车道内全范围随机分布，不留安全死角
  const laneLeft = ROAD_LEFT + lane * LANE_WIDTH;
  const maxOffset = LANE_WIDTH - CAR_W + 4; // 允许轻微跨车道覆盖
  const offset = Math.random() * maxOffset - 2;
  const x = laneLeft + offset;
  // 限制不超出道路边界
  const clampedX = Math.max(ROAD_LEFT + 1, Math.min(ROAD_RIGHT - CAR_W - 1, x));
  const colorIdx = Math.floor(Math.random() * COLORS.carBody.length);
  cars.push({
    x: clampedX,
    y: -CAR_H - Math.random() * 100,
    w: CAR_W,
    h: CAR_H,
    color: COLORS.carBody[colorIdx],
    speed: speed * (0.7 + Math.random() * 0.6),
  });
}

// ============ 绘制函数 ============
function drawRoad() {
  // 草地背景
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 草地纹理条纹
  ctx.fillStyle = COLORS.grassLight;
  for (let i = 0; i < CANVAS_H; i += 12) {
    const offset = ((i + roadOffset * 2) % 24);
    if (offset < 8) {
      ctx.fillRect(0, i, ROAD_LEFT - 5, 6);
      ctx.fillRect(ROAD_RIGHT + 5, i, CANVAS_W - ROAD_RIGHT - 5, 6);
    }
  }

  // 路面
  ctx.fillStyle = COLORS.road;
  ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, CANVAS_H);

  // 路面纹理（颗粒感）
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < CANVAS_H; y += 4) {
    const offsetY = (y + roadOffset * 3) % CANVAS_H;
    for (let x = ROAD_LEFT + 2; x < ROAD_RIGHT - 2; x += 4) {
      if (Math.random() > 0.7) {
        ctx.fillRect(x, offsetY, 2, 2);
      }
    }
  }

  // 道路边线
  ctx.fillStyle = COLORS.roadEdge;
  ctx.fillRect(ROAD_LEFT - 2, 0, 3, CANVAS_H);
  ctx.fillRect(ROAD_RIGHT - 1, 0, 3, CANVAS_H);

  // 车道虚线
  ctx.fillStyle = COLORS.roadLine;
  for (let lane = 1; lane < LANE_COUNT; lane++) {
    const lx = ROAD_LEFT + lane * LANE_WIDTH;
    for (let y = -20; y < CANVAS_H + 20; y += 40) {
      const dy = (y + roadOffset * 2) % (CANVAS_H + 40) - 20;
      ctx.fillRect(lx - 1, dy, 3, 20);
    }
  }
}

function drawCar(car) {
  const { x, y, w, h, color } = car;

  // 车身阴影
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x + 3, y + 3, w, h);

  // 车身主体
  ctx.fillStyle = color;
  roundRect(x, y, w, h, 4);

  // 车身条纹
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(x + 4, y + 10, w - 8, 4);

  // 车窗
  ctx.fillStyle = COLORS.carWindow;
  roundRect(x + 5, y + 4, w - 10, 12, 3);
  // 车窗反光
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x + 6, y + 5, w - 14, 5);

  // 前灯
  ctx.fillStyle = '#ffff88';
  ctx.fillRect(x + 3, y + 2, 5, 4);
  ctx.fillRect(x + w - 8, y + 2, 5, 4);

  // 尾灯
  ctx.fillStyle = '#ff4444';
  ctx.fillRect(x + 3, y + h - 5, 5, 3);
  ctx.fillRect(x + w - 8, y + h - 5, 5, 3);

  // 轮子
  ctx.fillStyle = COLORS.carWheel;
  ctx.fillRect(x - 2, y + 8, 4, 10);
  ctx.fillRect(x + w - 2, y + 8, 4, 10);
  ctx.fillRect(x - 2, y + h - 16, 4, 10);
  ctx.fillRect(x + w - 2, y + h - 16, 4, 10);
}

function drawPlayer() {
  const x = playerX;
  const y = playerY;

  // 车身阴影
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundRect(x + 3, y + 3, PLAYER_W, PLAYER_H, 5);

  // 车身主体
  ctx.fillStyle = COLORS.playerBody;
  roundRect(x, y, PLAYER_W, PLAYER_H, 5);

  // 红色条纹
  ctx.fillStyle = COLORS.playerStripe;
  ctx.fillRect(x + 3, y + 12, PLAYER_W - 6, 5);
  ctx.fillRect(x + 3, y + 30, PLAYER_W - 6, 5);

  // 车窗
  ctx.fillStyle = COLORS.playerWindow;
  roundRect(x + 4, y + 4, PLAYER_W - 8, 14, 3);
  ctx.fillStyle = 'rgba(135,206,235,0.5)';
  ctx.fillRect(x + 5, y + 5, PLAYER_W - 12, 6);

  // 前灯
  ctx.fillStyle = '#ffff88';
  ctx.fillRect(x + 4, y + 2, 6, 4);
  ctx.fillRect(x + PLAYER_W - 10, y + 2, 6, 4);

  // 尾灯
  ctx.fillStyle = '#ff4444';
  ctx.fillRect(x + 4, y + PLAYER_H - 5, 6, 4);
  ctx.fillRect(x + PLAYER_W - 10, y + PLAYER_H - 5, 6, 4);

  // 轮子
  ctx.fillStyle = COLORS.carWheel;
  ctx.fillRect(x - 2, y + 9, 4, 12);
  ctx.fillRect(x + PLAYER_W - 2, y + 9, 4, 12);
  ctx.fillRect(x - 2, y + PLAYER_H - 18, 4, 12);
  ctx.fillRect(x + PLAYER_W - 2, y + PLAYER_H - 18, 4, 12);

  // 排气管火焰（随速度变化）
  const showFlame = isBoosting || (speed > 1 && frameCount % 6 < 3);
  if (showFlame) {
    const flameSize = isBoosting ? 12 + Math.random() * 6 : 4 + speed;
    // 加速时蓝色火焰
    const flameColor1 = isBoosting ? '#00ccff' : '#ff6600';
    const flameColor2 = isBoosting ? '#88eeff' : '#ffcc00';
    ctx.fillStyle = flameColor1;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + PLAYER_H);
    ctx.lineTo(x + PLAYER_W / 2, y + PLAYER_H + flameSize + Math.random() * 4);
    ctx.lineTo(x + PLAYER_W - 8, y + PLAYER_H);
    ctx.fill();
    ctx.fillStyle = flameColor2;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + PLAYER_H);
    ctx.lineTo(x + PLAYER_W / 2, y + PLAYER_H + flameSize * 0.6);
    ctx.lineTo(x + PLAYER_W - 10, y + PLAYER_H);
    ctx.fill();
  }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
  ctx.fill();
}

// ============ 碰撞检测 ============
function checkCollision(ax, ay, aw, ah, bx, by, bw, bh) {
  // margin 为负值意味着碰撞判定更宽松，更早触发碰撞
  const margin = -2;
  return (
    ax + margin < bx + bw - margin &&
    ax + aw - margin > bx + margin &&
    ay + margin < by + bh - margin &&
    ay + ah - margin > by + margin
  );
}

// ============ 射击系统 ============
function shootBullet() {
  if (ammo <= 0 || gameState !== 'playing') return;
  ammo--;
  // 三连发子弹
  bullets.push({ x: playerX + PLAYER_W / 2 - 2, y: playerY - 8, w: 4, h: 12, speed: 8 });
  bullets.push({ x: playerX + PLAYER_W / 2 - 2 - 8, y: playerY - 4, w: 4, h: 12, speed: 8 });
  bullets.push({ x: playerX + PLAYER_W / 2 - 2 + 8, y: playerY - 4, w: 4, h: 12, speed: 8 });
}

function drawBullet(bullet) {
  // 子弹光晕
  ctx.fillStyle = 'rgba(255, 255, 100, 0.5)';
  ctx.beginPath();
  ctx.arc(bullet.x + 2, bullet.y + 6, 6, 0, Math.PI * 2);
  ctx.fill();
  // 子弹主体
  const gradient = ctx.createLinearGradient(bullet.x, bullet.y, bullet.x, bullet.y + bullet.h);
  gradient.addColorStop(0, '#ffff00');
  gradient.addColorStop(0.5, '#ffaa00');
  gradient.addColorStop(1, '#ff4400');
  ctx.fillStyle = gradient;
  ctx.fillRect(bullet.x, bullet.y, bullet.w, bullet.h);
}

// ============ 防死胡同：检测车道安全 ============
function getBlockedLanes() {
  const dangerZone = 120;
  const blocked = new Set();
  for (const car of cars) {
    const dy = car.y + car.h - playerY;
    if (dy > -dangerZone && dy < 20) {
      const lane = Math.floor((car.x + car.w / 2 - ROAD_LEFT) / LANE_WIDTH);
      if (lane >= 0 && lane < LANE_COUNT) {
        blocked.add(lane);
      }
    }
  }
  return blocked;
}

function ensureSpawnSafe(lane) {
  // 如果3条车道都被堵，强制避开中间车道以留出通道
  const blocked = getBlockedLanes();
  if (blocked.size >= LANE_COUNT) return lane; // 全都堵了就不管了
  if (blocked.size >= LANE_COUNT - 1) {
    // 只剩一条可通行，不要再堵那条
    for (let l = 0; l < LANE_COUNT; l++) {
      if (!blocked.has(l)) {
        // 30% 概率仍堵（留点挑战），70% 概率放过
        if (Math.random() < 0.7) {
          // 生成在别的车道
          const other = LANE_COUNT - 1 - l;
          return other >= 0 ? other : l;
        }
      }
    }
  }
  return lane;
}

// ============ 游戏循环 ============
function update() {
  if (gameState !== 'playing') return;

  frameCount++;

  // 速度随分数增长
  speed = 1 + Math.floor(score / 500) * 0.5;
  if (speed > 8) speed = 8;

  // 路面滚动
  roadOffset += speed * 1.5;

  // ========== 氮气加速 ==========
  if (isBoosting) {
    boostEnergy--;
    if (boostEnergy <= 0) {
      isBoosting = false;
      boostEnergy = 0;
      boostCooldown = BOOST_COOLDOWN;
      boostOverlay.classList.remove('active');
    }
  } else if (boostCooldown > 0) {
    boostCooldown--;
  } else {
    // 加速能量自动回复
    boostRecharge++;
    if (boostRecharge >= 4 && boostEnergy < MAX_BOOST) {
      boostRecharge = 0;
      boostEnergy += 0.5;
      if (boostEnergy > MAX_BOOST) boostEnergy = MAX_BOOST;
    }
  }

  // ========== 弹药回复 ==========
  if (ammo < MAX_AMMO) {
    ammoRecharge++;
    if (ammoRecharge >= AMMO_RECHARGE_TIME) {
      ammoRecharge = 0;
      ammo++;
    }
  }

  // ========== 玩家移动 ==========
  const moveSpeed = isBoosting ? 6 : 4;
  if (keys['ArrowLeft'] || keys['a'] || keys['A']) {
    playerX -= moveSpeed;
  }
  if (keys['ArrowRight'] || keys['d'] || keys['D']) {
    playerX += moveSpeed;
  }

  // 边界限制
  if (playerX < ROAD_LEFT + 2) playerX = ROAD_LEFT + 2;
  if (playerX > ROAD_RIGHT - PLAYER_W - 2) playerX = ROAD_RIGHT - PLAYER_W - 2;

  // ========== 生成敌车 ==========
  const spawnRate = Math.max(20, baseSpawnRate - score / 20);
  spawnTimer++;
  if (spawnTimer >= spawnRate) {
    spawnTimer = 0;
    spawnCar();
    // 高难度时偶尔同时生成两辆
    if (speed > 3 && Math.random() < 0.3) {
      spawnCar();
    }
  }

  // ========== 更新子弹 ==========
  for (let i = bullets.length - 1; i >= 0; i--) {
    bullets[i].y -= bullets[i].speed;
    if (bullets[i].y < -20) {
      bullets.splice(i, 1);
      continue;
    }
    // 子弹击中敌车
    let hit = false;
    for (let j = cars.length - 1; j >= 0; j--) {
      if (
        bullets[i] &&
        bullets[i].x < cars[j].x + cars[j].w &&
        bullets[i].x + bullets[i].w > cars[j].x &&
        bullets[i].y < cars[j].y + cars[j].h &&
        bullets[i].y + bullets[i].h > cars[j].y
      ) {
        // 击毁敌车，加分
        cars.splice(j, 1);
        score += 25;
        hit = true;
        break;
      }
    }
    if (hit && i < bullets.length) {
      bullets.splice(i, 1);
    }
  }

  // ========== 更新敌车位置 ==========
  for (let i = cars.length - 1; i >= 0; i--) {
    const car = cars[i];
    car.y += car.speed * 2;

    // 移除屏幕外的车
    if (car.y > CANVAS_H + 50) {
      cars.splice(i, 1);
      score += 10;
      continue;
    }

    // 碰撞检测（加速期间无敌）
    if (!isBoosting && checkCollision(playerX, playerY, PLAYER_W, PLAYER_H, car.x, car.y, car.w, car.h)) {
      gameOver();
      return;
    }
  }

  // ========== 加分（存活奖励）==========
  if (frameCount % 5 === 0) {
    score += Math.floor(speed);
  }

  // ========== 更新 HUD ==========
  scoreEl.textContent = score;
  speedEl.textContent = speed.toFixed(1);
  if (score > highScore) {
    highScore = score;
    highScoreEl.textContent = highScore;
  }
  // 弹药/能量条
  ammoEl.textContent = ammo;
  ammoBarEl.style.width = (ammo / MAX_AMMO * 100) + '%';
  boostEl.textContent = Math.floor(boostEnergy);
  boostBarEl.style.width = boostEnergy + '%';
  if (isBoosting) {
    boostBarEl.style.background = '#ff4400';
  } else if (boostCooldown > 0) {
    boostBarEl.style.background = '#555';
  } else {
    boostBarEl.style.background = '#00ccff';
  }
}

function draw() {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  drawRoad();

  // 绘制敌车
  cars.forEach(car => drawCar(car));

  // 绘制子弹
  bullets.forEach(b => drawBullet(b));

  // 碰撞警告闪烁（加速时不显示）
  if (!isBoosting) {
    const dangerClose = cars.some(car => {
      const dy = car.y + car.h - playerY;
      const dx = Math.abs((car.x + car.w / 2) - (playerX + PLAYER_W / 2));
      return dy > -20 && dy < 40 && dx < LANE_WIDTH * 0.8;
    });
    if (dangerClose && frameCount % 10 < 5) {
      ctx.fillStyle = COLORS.dangerFlash;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
  }

  // 加速时的特效
  if (isBoosting) {
    ctx.fillStyle = 'rgba(0, 180, 255, 0.15)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // 绘制玩家车
  drawPlayer();
}

function gameLoop() {
  update();
  draw();
  animationId = requestAnimationFrame(gameLoop);
}

// ============ 游戏控制 ============
function startGame() {
  score = 0;
  speed = 1;
  roadOffset = 0;
  playerX = CANVAS_W / 2 - PLAYER_W / 2;
  cars = [];
  bullets = [];
  frameCount = 0;
  spawnTimer = 0;
  gameState = 'playing';

  // 重置射击和加速系统
  ammo = MAX_AMMO;
  ammoRecharge = 0;
  boostEnergy = MAX_BOOST;
  isBoosting = false;
  boostCooldown = 0;
  boostRecharge = 0;
  boostOverlay.classList.remove('active');

  scoreEl.textContent = '0';
  highScoreEl.textContent = highScore;
  speedEl.textContent = '1.0';
  ammoEl.textContent = ammo;
  ammoBarEl.style.width = '100%';
  boostEl.textContent = MAX_BOOST;
  boostBarEl.style.width = '100%';
  boostBarEl.style.background = '#00ccff';

  startScreen.classList.remove('active');
  overScreen.classList.remove('active');
  gameScreen.classList.add('active');

  if (animationId) cancelAnimationFrame(animationId);
  gameLoop();
}

function gameOver() {
  gameState = 'over';
  cancelAnimationFrame(animationId);
  animationId = null;

  // 保存最高分
  if (score > highScore) {
    highScore = score;
    try {
      localStorage.setItem('racingHighScore', highScore.toString());
    } catch (e) {}
    newRecordEl.style.display = 'block';
  } else {
    newRecordEl.style.display = 'none';
  }

  finalScoreEl.textContent = score;
  startHighScoreEl.textContent = highScore;

  gameScreen.classList.remove('active');
  overScreen.classList.add('active');
}

function goHome() {
  gameState = 'start';
  cancelAnimationFrame(animationId);
  animationId = null;
  startHighScoreEl.textContent = highScore;
  overScreen.classList.remove('active');
  gameScreen.classList.remove('active');
  aboutScreen.classList.remove('active');
  startScreen.classList.add('active');
}

function showAbout() {
  gameState = 'start';
  cancelAnimationFrame(animationId);
  animationId = null;
  startScreen.classList.remove('active');
  gameScreen.classList.remove('active');
  overScreen.classList.remove('active');
  aboutScreen.classList.add('active');
}

function backFromAbout() {
  gameState = 'start';
  startHighScoreEl.textContent = highScore;
  aboutScreen.classList.remove('active');
  startScreen.classList.add('active');
}

// ============ 事件监听 ============
// 键盘
document.addEventListener('keydown', (e) => {
  keys[e.key] = true;

  // 空格 / 上键：氮气加速
  if ((e.key === ' ' || e.key === 'ArrowUp') && gameState === 'playing') {
    e.preventDefault();
    if (!isBoosting && boostCooldown <= 0 && boostEnergy > 20) {
      isBoosting = true;
      boostOverlay.classList.add('active');
    }
  }

  // J 键：射击
  if ((e.key === 'j' || e.key === 'J') && gameState === 'playing') {
    e.preventDefault();
    shootBullet();
  }

  if (e.key === 'ArrowDown') {
    e.preventDefault();
  }
});

document.addEventListener('keyup', (e) => {
  keys[e.key] = false;
});

// 移动端触摸控制
const btnLeft = document.getElementById('btnLeft');
const btnRight = document.getElementById('btnRight');
const btnShoot = document.getElementById('btnShoot');
const btnBoost = document.getElementById('btnBoost');

if (btnLeft) {
  btnLeft.addEventListener('touchstart', (e) => { e.preventDefault(); keys['ArrowLeft'] = true; });
  btnLeft.addEventListener('touchend', () => { keys['ArrowLeft'] = false; });
  btnLeft.addEventListener('mousedown', () => { keys['ArrowLeft'] = true; });
  btnLeft.addEventListener('mouseup', () => { keys['ArrowLeft'] = false; });
  btnLeft.addEventListener('mouseleave', () => { keys['ArrowLeft'] = false; });
}

if (btnRight) {
  btnRight.addEventListener('touchstart', (e) => { e.preventDefault(); keys['ArrowRight'] = true; });
  btnRight.addEventListener('touchend', () => { keys['ArrowRight'] = false; });
  btnRight.addEventListener('mousedown', () => { keys['ArrowRight'] = true; });
  btnRight.addEventListener('mouseup', () => { keys['ArrowRight'] = false; });
  btnRight.addEventListener('mouseleave', () => { keys['ArrowRight'] = false; });
}

// 射击按钮
if (btnShoot) {
  btnShoot.addEventListener('touchstart', (e) => { e.preventDefault(); shootBullet(); });
  btnShoot.addEventListener('mousedown', (e) => { e.preventDefault(); shootBullet(); });
}

// 加速按钮
if (btnBoost) {
  const doBoost = () => {
    if (!isBoosting && boostCooldown <= 0 && boostEnergy > 20) {
      isBoosting = true;
      boostOverlay.classList.add('active');
    }
  };
  btnBoost.addEventListener('touchstart', (e) => { e.preventDefault(); doBoost(); });
  btnBoost.addEventListener('mousedown', (e) => { e.preventDefault(); doBoost(); });
}

// 按钮事件
document.getElementById('btnStart').addEventListener('click', startGame);
document.getElementById('btnRestart').addEventListener('click', startGame);
document.getElementById('btnHome').addEventListener('click', goHome);
document.getElementById('btnAbout').addEventListener('click', showAbout);
document.getElementById('btnBackFromAbout').addEventListener('click', backFromAbout);

// 初始化显示
startHighScoreEl.textContent = highScore;
