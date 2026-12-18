import { sound } from './audio.js';
import { ReactiveGrid } from './grid.js';
import { ParticleSystem } from './particles.js';
import { Player, Projectile, Enemy } from './entities.js';

const UPGRADES = [
  {
    id: 'split',
    tag: 'WEAPONRY',
    title: 'Twin Pulse Matrix',
    desc: 'Adds +1 split projectile per shot and increases fire rate by 15%.',
    apply: (p) => { p.splitShot += 1; p.fireRateMult *= 1.15; },
  },
  {
    id: 'overclock',
    tag: 'OFFENSE',
    title: 'Kinetic Overclock',
    desc: 'Boosts all weapon and Phase Dash damage by 30%.',
    apply: (p) => { p.damageMult *= 1.3; },
  },
  {
    id: 'chrono',
    tag: 'TIME CORE',
    title: 'Chrono Capacitor',
    desc: 'Reduces Chrono-Shift energy drain by 35% and adds +25 Max Chrono.',
    apply: (p) => { p.chronoDrainMult *= 0.65; p.maxChrono += 25; p.chrono = p.maxChrono; },
  },
  {
    id: 'reflect',
    tag: 'DEFENSE',
    title: 'Aegis Reflector',
    desc: 'Expands Phase Dash bullet-reflection radius by 45% and restores 25 Hull.',
    apply: (p) => { p.dashReflectRadius *= 1.45; p.hp = Math.min(p.maxHp, p.hp + 25); },
  },
  {
    id: 'vampiric',
    tag: 'SUSTAIN',
    title: 'Siphon Thrusters',
    desc: 'Restores +6 Hull whenever you slice an enemy or reflect a projectile.',
    apply: (p) => { p.vampiricDash += 6; },
  },
  {
    id: 'shards',
    tag: 'SWARM',
    title: 'Homing Shards',
    desc: 'Destroyed enemies release 2 homing plasma shards that seek nearby targets.',
    apply: (p) => { p.homingOnKill = true; p.maxHp += 15; p.hp = Math.min(p.maxHp, p.hp + 15); },
  },
];

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.ui = {
      hud: document.getElementById('hud'),
      score: document.getElementById('hud-score'),
      combo: document.getElementById('hud-combo'),
      wave: document.getElementById('hud-wave'),
      hpText: document.getElementById('hud-hp-text'),
      hpFill: document.getElementById('hud-hp-fill'),
      chronoText: document.getElementById('hud-chrono-text'),
      chronoFill: document.getElementById('hud-chrono-fill'),
      novaText: document.getElementById('hud-nova-text'),
      novaFill: document.getElementById('hud-nova-fill'),
      bossWrap: document.getElementById('boss-bar-wrap'),
      bossFill: document.getElementById('boss-hp-fill'),
      title: document.getElementById('overlay-title'),
      upgrade: document.getElementById('overlay-upgrade'),
      upgradeCards: document.getElementById('upgrade-cards'),
      pause: document.getElementById('overlay-pause'),
      gameover: document.getElementById('overlay-gameover'),
      titleBestScore: document.getElementById('title-best-score'),
      titleBestWave: document.getElementById('title-best-wave'),
      goScore: document.getElementById('go-score'),
      goWave: document.getElementById('go-wave'),
      goCombo: document.getElementById('go-combo'),
      goBest: document.getElementById('go-best'),
      btnMute: document.getElementById('btn-mute'),
    };

    this.state = 'title'; // title | playing | upgrade | paused | gameover
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.grid = new ReactiveGrid(this.width, this.height, 48);
    this.particles = new ParticleSystem();

    this.keys = new Set();
    this.mouse = { x: this.width / 2, y: this.height / 2, left: false, right: false };

    this.player = null;
    this.projectiles = [];
    this.enemies = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;

    this.score = 0;
    this.wave = 1;
    this.combo = 1;
    this.peakCombo = 1;
    this.comboTimer = 0;
    this.shake = 0;
    this.hitStop = 0;
    this.chronoBlend = 0;

    this.bestScore = Number(localStorage.getItem('aether_best_score') || 0);
    this.bestWave = Number(localStorage.getItem('aether_best_wave') || 0);
    this.ui.titleBestScore.textContent = this.bestScore.toLocaleString();
    this.ui.titleBestWave.textContent = this.bestWave;

    this._bindEvents();
    this._resize();
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);

      if (code === 'Space' && this.state === 'playing') {
        e.preventDefault();
        this._triggerDash();
      } else if (code === 'KeyQ' && this.state === 'playing') {
        this._triggerNova();
      } else if (code === 'Escape') {
        if (this.state === 'playing') this._setState('paused');
        else if (this.state === 'paused') this._setState('playing');
      } else if (code === 'KeyR' && this.state === 'gameover') {
        this.startRun();
      } else if (code === 'KeyM') {
        this._toggleMute();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      sound.init();
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.getElementById('btn-start').addEventListener('click', () => {
      sound.init();
      this.startRun();
    });
    document.getElementById('btn-resume').addEventListener('click', () => this._setState('playing'));
    document.getElementById('btn-restart-pause').addEventListener('click', () => this.startRun());
    document.getElementById('btn-restart').addEventListener('click', () => this.startRun());
    this.ui.btnMute.addEventListener('click', () => this._toggleMute());
  }

  _toggleMute() {
    sound.init();
    const muted = sound.toggleMute();
    this.ui.btnMute.textContent = muted ? '🔇' : '🔊';
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.grid.resize(this.width, this.height);
  }

  _setState(next) {
    this.state = next;
    this.ui.title.classList.toggle('hidden', next !== 'title');
    this.ui.upgrade.classList.toggle('hidden', next !== 'upgrade');
    this.ui.pause.classList.toggle('hidden', next !== 'paused');
    this.ui.gameover.classList.toggle('hidden', next !== 'gameover');
    this.ui.hud.classList.toggle('hidden', next === 'title');
    if (next !== 'playing') sound.setTimeScale(1);
  }

  startRun() {
    this.player = new Player(this.width / 2, this.height / 2);
    this.projectiles = [];
    this.enemies = [];
    this.particles.clear();
    this.score = 0;
    this.wave = 1;
    this.combo = 1;
    this.peakCombo = 1;
    this.comboTimer = 0;
    this.shake = 0;
    this.hitStop = 0;
    this._startWave(1);
    this._setState('playing');
  }

  _startWave(waveNum) {
    this.wave = waveNum;
    this.spawnQueue = [];
    this.spawnTimer = 0.25;

    if (waveNum % 5 === 0) {
      this.spawnQueue.push('boss');
      const escorts = 2 + Math.floor(waveNum / 5);
      for (let i = 0; i < escorts; i++) this.spawnQueue.push('swarmer');
      this.particles.text(this.width / 2, this.height * 0.28, `WARNING: ARCHITECT WAVE ${waveNum}`, '#ff2e93', 20);
    } else {
      const total = 5 + waveNum * 2;
      for (let i = 0; i < total; i++) {
        const r = Math.random();
        if (waveNum >= 3 && r < 0.16) this.spawnQueue.push('bomber');
        else if (waveNum >= 2 && r < 0.36) this.spawnQueue.push('orbiter');
        else if (r < 0.58) this.spawnQueue.push('sniper');
        else this.spawnQueue.push('swarmer');
      }
      this.particles.text(this.width / 2, this.height * 0.28, `WAVE ${String(waveNum).padStart(2, '0')}`, '#5ce1e6', 20);
    }
  }

  _spawnEnemyFromEdge(type) {
    const pad = 36;
    const side = Math.floor(Math.random() * 4);
    let x, y;
    if (side === 0) { x = Math.random() * this.width; y = -pad; }
    else if (side === 1) { x = this.width + pad; y = Math.random() * this.height; }
    else if (side === 2) { x = Math.random() * this.width; y = this.height + pad; }
    else { x = -pad; y = Math.random() * this.height; }

    this.enemies.push(new Enemy(type, x, y, this.wave));
  }

  _triggerDash() {
    const p = this.player;
    if (!p || p.dashCooldown > 0 || p.isDashing) return;

    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = 0.16;
    p.dashCooldown = 0.55;
    p.invulnTimer = 0.22;

    sound.dash();
    this.grid.applyImpulse(p.x, p.y, 160, 260);
    this.particles.ring(p.x, p.y, 58, '#5ce1e6', 0.25, 2.5);
  }

  _triggerNova() {
    const p = this.player;
    if (!p || p.nova < 100) return;

    p.nova = 0;
    sound.nova();
    this.shake = 18;
    this.hitStop = 0.045;
    this.grid.applyImpulse(p.x, p.y, 460, 720);
    this.particles.ring(p.x, p.y, 420, '#ffb84d', 0.55, 5);
    this.particles.burst(p.x, p.y, '#ff2e93', 36, 120, 480, 4, 0.6);

    // Vaporize enemy bullets into homing player shards!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.owner === 'enemy') {
        pr.owner = 'reflected';
        pr.homing = true;
        pr.damage = 36 * p.damageMult;
        pr.color = '#ffb84d';
        pr.life = 2.6;
        const a = Math.atan2(pr.y - p.y, pr.x - p.x);
        pr.vx = Math.cos(a) * 520;
        pr.vy = Math.sin(a) * 520;
      }
    }

    // Damage all enemies on screen
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < 440) {
        this._damageEnemy(e, 110 * p.damageMult, i);
      }
    }
  }

  _addCombo(amount = 1) {
    this.combo = Math.min(16, this.combo + amount);
    if (this.combo > this.peakCombo) this.peakCombo = this.combo;
    this.comboTimer = 3.2;
  }

  _damageEnemy(e, amount, idx) {
    e.hp -= amount;
    e.hitFlash = 0.08;
    if (e.hp > 0) {
      sound.hit();
      return false;
    }

    // Killed
    this.enemies.splice(idx, 1);
    this._addCombo(1);
    const pts = e.score * this.combo;
    this.score += pts;

    if (this.player) {
      this.player.nova = Math.min(100, this.player.nova + (e.type === 'boss' ? 40 : 6));
      if (this.player.homingOnKill) {
        for (let k = 0; k < 2; k++) {
          const a = Math.random() * Math.PI * 2;
          this.projectiles.push(
            new Projectile(e.x, e.y, Math.cos(a) * 420, Math.sin(a) * 420, 'player', {
              damage: 18 * this.player.damageMult,
              homing: true,
              color: '#6bff8e',
              life: 2.0,
            })
          );
        }
      }
    }

    const scale = e.type === 'boss' ? 2.4 : e.type === 'bomber' ? 1.5 : 1;
    sound.explode(scale);
    this.shake = Math.max(this.shake, 5 * scale);
    if (scale > 1.2) this.hitStop = 0.03;

    this.grid.applyImpulse(e.x, e.y, 150 * scale, 260 * scale);
    this.particles.burst(e.x, e.y, e.color, Math.round(18 * scale), 80, 340 * scale, 3.2, 0.5);
    this.particles.ring(e.x, e.y, 55 * scale, e.color, 0.32, 2.5);
    this.particles.text(e.x, e.y - 10, `+${pts}`, '#ffb84d', e.type === 'boss' ? 18 : 12);

    // Bomber chain explosion
    if (e.type === 'bomber') {
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const other = this.enemies[j];
        if (Math.hypot(other.x - e.x, other.y - e.y) < 130) {
          this._damageEnemy(other, 65, j);
        }
      }
    }
    return true;
  }

  _showUpgrades() {
    this._setState('upgrade');
    sound.powerup();
    const pool = [...UPGRADES].sort(() => Math.random() - 0.5).slice(0, 3);
    this.ui.upgradeCards.innerHTML = '';

    for (const upg of pool) {
      const card = document.createElement('button');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <span class="card-tag">${upg.tag}</span>
        <span class="card-title">${upg.title}</span>
        <span class="card-desc">${upg.desc}</span>
      `;
      card.addEventListener('click', () => {
        upg.apply(this.player);
        this._startWave(this.wave + 1);
        this._setState('playing');
      });
      this.ui.upgradeCards.appendChild(card);
    }
  }

  _gameOver() {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem('aether_best_score', String(this.bestScore));
    }
    if (this.wave > this.bestWave) {
      this.bestWave = this.wave;
      localStorage.setItem('aether_best_wave', String(this.bestWave));
    }

    this.ui.goScore.textContent = this.score.toLocaleString();
    this.ui.goWave.textContent = this.wave;
    this.ui.goCombo.textContent = `x${this.peakCombo}`;
    this.ui.goBest.textContent = this.bestScore.toLocaleString();
    this.ui.titleBestScore.textContent = this.bestScore.toLocaleString();
    this.ui.titleBestWave.textContent = this.bestWave;

    this._setState('gameover');
  }

  _loop(now) {
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.state === 'playing') {
      if (this.hitStop > 0) {
        this.hitStop -= rawDt;
      } else {
        this._updatePlaying(rawDt);
      }
      sound.updateMusic(rawDt, true);
    } else if (this.state === 'title') {
      this.grid.update(rawDt);
      this.particles.update(rawDt);
      if (Math.random() < 0.04) {
        this.particles.burst(
          Math.random() * this.width,
          Math.random() * this.height,
          Math.random() < 0.5 ? '#5ce1e6' : '#ff2e93',
          2, 15, 45, 2, 0.9
        );
      }
    }

    this._render();
    requestAnimationFrame((t) => this._loop(t));
  }

  _updatePlaying(rawDt) {
    const p = this.player;
    const chronoInput = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mouse.right) && p.chrono > 2;
    const worldScale = chronoInput ? 0.16 : 1.0;
    const playerScale = chronoInput ? 0.72 : 1.0;

    this.chronoBlend += ((chronoInput ? 1 : 0) - this.chronoBlend) * Math.min(1, rawDt * 14);
    sound.setTimeScale(worldScale);

    if (chronoInput) {
      p.chrono = Math.max(0, p.chrono - 28 * p.chronoDrainMult * rawDt);
    } else {
      p.chrono = Math.min(p.maxChrono, p.chrono + 16 * rawDt);
    }

    const pDt = rawDt * playerScale;
    const wDt = rawDt * worldScale;

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= rawDt;
      if (this.comboTimer <= 0) {
        this.combo = Math.max(1, this.combo - 1);
        this.comboTimer = 1.6;
      }
    }

    // Player movement
    p.angle = Math.atan2(this.mouse.y - p.y, this.mouse.x - p.x);
    if (p.dashCooldown > 0) p.dashCooldown -= rawDt;
    if (p.invulnTimer > 0) p.invulnTimer -= rawDt;

    if (p.isDashing) {
      p.dashTimer -= rawDt;
      p.vx = p.dashDirX * 860;
      p.vy = p.dashDirY * 860;
      this.particles.afterimage(p.x, p.y, p.angle, '#5ce1e6');
    } else {
      let mx = 0;
      let my = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

      const accel = 1850;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        p.vx += (mx / len) * accel * pDt;
        p.vy += (my / len) * accel * pDt;
      }
      const drag = Math.pow(0.015, pDt);
      p.vx *= drag;
      p.vy *= drag;
    }

    p.x = Math.max(18, Math.min(this.width - 18, p.x + p.vx * pDt));
    p.y = Math.max(18, Math.min(this.height - 18, p.y + p.vy * pDt));

    // Player firing
    p.fireTimer -= pDt;
    if (this.mouse.left && p.fireTimer <= 0 && !p.isDashing) {
      p.fireTimer = 0.13 / p.fireRateMult;
      sound.shoot();

      const totalShots = 1 + p.splitShot * 2;
      const spread = 0.11;
      for (let i = 0; i < totalShots; i++) {
        const offset = (i - (totalShots - 1) / 2) * spread;
        const a = p.angle + offset;
        this.projectiles.push(
          new Projectile(
            p.x + Math.cos(a) * 18,
            p.y + Math.sin(a) * 18,
            Math.cos(a) * 760,
            Math.sin(a) * 760,
            'player',
            { damage: 22 * p.damageMult }
          )
        );
      }
    }

    // Spawn queue
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= wDt;
      if (this.spawnTimer <= 0) {
        this._spawnEnemyFromEdge(this.spawnQueue.shift());
        this.spawnTimer = 0.45;
      }
    } else if (this.enemies.length === 0) {
      this._showUpgrades();
      return;
    }

    // Update enemies
    const spawnProj = (x, y, vx, vy, owner, opts) => {
      this.projectiles.push(new Projectile(x, y, vx, vy, owner, opts));
    };

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.update(wDt, p, spawnProj);

      // Dash slice or body collision
      const dist = Math.hypot(e.x - p.x, e.y - p.y);
      if (dist < e.radius + p.radius + (p.isDashing ? 14 : 0)) {
        if (p.isDashing) {
          const killed = this._damageEnemy(e, 58 * p.damageMult, i);
          this.particles.spark(e.x, e.y, p.angle, '#5ce1e6', 10);
          if (killed && p.vampiricDash > 0) {
            p.hp = Math.min(p.maxHp, p.hp + p.vampiricDash);
          }
          continue;
        } else if (p.invulnTimer <= 0) {
          this._hurtPlayer(18);
        }
      }
    }

    // Update projectiles & collisions
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const dt = pr.owner === 'enemy' ? wDt : pDt;
      pr.update(dt, this.enemies);

      if (pr.life <= 0 || pr.x < -80 || pr.x > this.width + 80 || pr.y < -80 || pr.y > this.height + 80) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.owner === 'enemy') {
        const d = Math.hypot(pr.x - p.x, pr.y - p.y);
        // Phase Dash Reflection!
        if (p.isDashing && d < p.dashReflectRadius) {
          pr.owner = 'reflected';
          pr.color = '#ffb84d';
          pr.damage = 68 * p.damageMult;
          pr.life = 2.2;
          const speed = Math.max(680, Math.hypot(pr.vx, pr.vy) * 2.1);
          pr.vx = Math.cos(p.angle) * speed;
          pr.vy = Math.sin(p.angle) * speed;

          sound.reflect();
          this._addCombo(1);
          this.hitStop = 0.022;
          this.particles.ring(pr.x, pr.y, 34, '#ffb84d', 0.22, 2);
          this.particles.text(pr.x, pr.y - 10, 'REFLECT!', '#ffb84d', 12);
          if (p.vampiricDash > 0) {
            p.hp = Math.min(p.maxHp, p.hp + p.vampiricDash);
          }
          continue;
        }

        if (d < pr.radius + p.radius - 2 && p.invulnTimer <= 0) {
          this.projectiles.splice(i, 1);
          this._hurtPlayer(pr.damage);
        }
      } else {
        // Player or reflected projectile vs enemies
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (pr.hitSet.has(e.id)) continue;
          if (Math.hypot(pr.x - e.x, pr.y - e.y) < pr.radius + e.radius) {
            pr.hitSet.add(e.id);
            this.particles.spark(pr.x, pr.y, Math.atan2(pr.vy, pr.vx), pr.color, 5);
            this._damageEnemy(e, pr.damage, j);
            if (pr.pierce > 0) {
              pr.pierce--;
            } else {
              this.projectiles.splice(i, 1);
            }
            break;
          }
        }
      }
    }

    this.grid.update(rawDt);
    this.particles.update(rawDt);
    this.shake = Math.max(0, this.shake - rawDt * 38);

    this._syncHUD();
  }

  _hurtPlayer(amount) {
    const p = this.player;
    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.75;
    this.combo = 1;
    this.shake = 14;
    sound.damage();
    this.grid.applyImpulse(p.x, p.y, 190, 320);
    this.particles.burst(p.x, p.y, '#ff3b5c', 18, 90, 290, 3, 0.4);

    if (p.hp <= 0) {
      this._gameOver();
    }
  }

  _syncHUD() {
    const p = this.player;
    this.ui.score.textContent = String(this.score).padStart(6, '0');
    this.ui.combo.textContent = `x${this.combo}`;
    this.ui.wave.textContent = String(this.wave).padStart(2, '0');

    this.ui.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    this.ui.hpFill.style.width = `${(p.hp / p.maxHp) * 100}%`;

    const chronoPct = Math.round((p.chrono / p.maxChrono) * 100);
    this.ui.chronoText.textContent = `${chronoPct}%`;
    this.ui.chronoFill.style.width = `${chronoPct}%`;

    const novaPct = Math.round(p.nova);
    this.ui.novaText.textContent = novaPct >= 100 ? 'READY!' : `${novaPct}%`;
    this.ui.novaFill.style.width = `${novaPct}%`;

    const boss = this.enemies.find((e) => e.type === 'boss');
    this.ui.bossWrap.classList.toggle('hidden', !boss);
    if (boss) {
      this.ui.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    }
  }

  _render() {
    const ctx = this.ctx;
    ctx.save();

    // Dark obsidian clear
    ctx.fillStyle = '#06080f';
    ctx.fillRect(0, 0, this.width, this.height);

    // Screen shake
    if (this.shake > 0.2) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(sx, sy);
    }

    this.grid.draw(ctx, this.chronoBlend);
    this.particles.draw(ctx);

    if (this.state !== 'title' && this.player) {
      for (const pr of this.projectiles) pr.draw(ctx);
      for (const e of this.enemies) e.draw(ctx);
      this.player.draw(ctx, this.chronoBlend > 0.35);
    }

    ctx.restore();

    // Chrono-Shift radial vignette
    if (this.chronoBlend > 0.02) {
      const grad = ctx.createRadialGradient(
        this.width / 2, this.height / 2, this.height * 0.25,
        this.width / 2, this.height / 2, this.width * 0.75
      );
      grad.addColorStop(0, 'rgba(92, 225, 230, 0)');
      grad.addColorStop(1, `rgba(20, 120, 160, ${0.28 * this.chronoBlend})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }
}

new Game();
