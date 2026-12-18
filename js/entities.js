// Player, Projectiles, Enemies, and Boss entities

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 14;
    this.angle = 0;

    this.hp = 100;
    this.maxHp = 100;
    this.chrono = 100;
    this.maxChrono = 100;
    this.nova = 30;

    this.fireTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashDirX = 1;
    this.dashDirY = 0;
    this.invulnTimer = 0;

    // Upgradeable stats
    this.fireRateMult = 1;
    this.damageMult = 1;
    this.splitShot = 0;
    this.dashReflectRadius = 64;
    this.vampiricDash = 0;
    this.chronoDrainMult = 1;
    this.homingOnKill = false;
  }

  get isDashing() {
    return this.dashTimer > 0;
  }

  draw(ctx, chronoActive) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Chrono targeting laser
    if (chronoActive) {
      ctx.save();
      ctx.rotate(this.angle);
      const grad = ctx.createLinearGradient(0, 0, 320, 0);
      grad.addColorStop(0, 'rgba(92, 225, 230, 0.55)');
      grad.addColorStop(1, 'rgba(92, 225, 230, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(320, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Dash reflect aura
    if (this.isDashing) {
      ctx.strokeStyle = 'rgba(92, 225, 230, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, this.dashReflectRadius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(this.angle);

    // Blink on invulnerability
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 24) % 2 === 0 && !this.isDashing) {
      ctx.globalAlpha = 0.45;
    }

    // Thruster flame
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 30 || this.isDashing) {
      const flameLen = this.isDashing ? 26 : 10 + Math.random() * 8;
      ctx.fillStyle = this.isDashing ? '#ff2e93' : '#5ce1e6';
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-10 - flameLen, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
    }

    // Ship hull
    ctx.shadowColor = '#5ce1e6';
    ctx.shadowBlur = this.isDashing ? 22 : 12;
    ctx.fillStyle = '#0c1829';
    ctx.strokeStyle = this.isDashing ? '#ffffff' : '#5ce1e6';
    ctx.lineWidth = 2.2;

    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-13, -11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-13, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit core
    ctx.fillStyle = '#ff2e93';
    ctx.beginPath();
    ctx.arc(2, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

export class Projectile {
  constructor(x, y, vx, vy, owner, opts = {}) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.owner = owner; // 'player' | 'enemy' | 'reflected'
    this.radius = opts.radius ?? (owner === 'enemy' ? 5 : 4);
    this.damage = opts.damage ?? 22;
    this.color = opts.color ?? (owner === 'enemy' ? '#ff3b5c' : owner === 'reflected' ? '#ffb84d' : '#5ce1e6');
    this.life = opts.life ?? 2.4;
    this.homing = opts.homing ?? false;
    this.pierce = opts.pierce ?? 0;
    this.hitSet = new Set();
  }

  update(dt, enemies) {
    if (this.homing && enemies && enemies.length > 0) {
      let nearest = null;
      let bestDist = 380;
      for (const e of enemies) {
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (nearest) {
        const speed = Math.hypot(this.vx, this.vy);
        const desiredAngle = Math.atan2(nearest.y - this.y, nearest.x - this.x);
        const curAngle = Math.atan2(this.vy, this.vx);
        let diff = desiredAngle - curAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = Math.max(-6.5 * dt, Math.min(6.5 * dt, diff));
        const nextAngle = curAngle + turn;
        this.vx = Math.cos(nextAngle) * speed;
        this.vy = Math.sin(nextAngle) * speed;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    const angle = Math.atan2(this.vy, this.vx);
    ctx.rotate(angle);
    ctx.shadowColor = this.color;
    ctx.shadowBlur = this.owner === 'reflected' ? 16 : 9;
    ctx.fillStyle = this.color;

    if (this.owner === 'enemy') {
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(-8, -2.5, 16, 5, 2.5);
      ctx.fill();
    }
    ctx.restore();
  }
}

export class Enemy {
  constructor(type, x, y, wave = 1) {
    this.id = Math.random().toString(36).slice(2);
    this.type = type;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.hitFlash = 0;
    this.fireTimer = 0.8 + Math.random() * 0.9;
    this.phaseTimer = 0;
    this.telegraph = 0; // For sniper laser sight

    const scale = 1 + (wave - 1) * 0.14;

    if (type === 'swarmer') {
      this.radius = 13;
      this.hp = Math.round(28 * scale);
      this.speed = 185 + Math.min(90, wave * 6);
      this.color = '#ff2e93';
      this.score = 100;
    } else if (type === 'sniper') {
      this.radius = 15;
      this.hp = Math.round(45 * scale);
      this.speed = 95;
      this.color = '#ffb84d';
      this.score = 180;
      this.fireTimer = 1.4 + Math.random() * 0.8;
    } else if (type === 'orbiter') {
      this.radius = 17;
      this.hp = Math.round(68 * scale);
      this.speed = 135;
      this.color = '#a855f7';
      this.score = 220;
      this.orbitDir = Math.random() < 0.5 ? 1 : -1;
    } else if (type === 'bomber') {
      this.radius = 21;
      this.hp = Math.round(95 * scale);
      this.speed = 82;
      this.color = '#ff6b35';
      this.score = 260;
    } else if (type === 'boss') {
      this.radius = 44;
      this.hp = Math.round(900 * (1 + Math.floor(wave / 5) * 0.55));
      this.speed = 68;
      this.color = '#ff2e93';
      this.score = 2000;
      this.fireTimer = 1.2;
      this.patternIdx = 0;
      this.spiralAngle = 0;
    }
    this.maxHp = this.hp;
  }

  update(dt, player, spawnProjectile) {
    if (this.hitFlash > 0) this.hitFlash -= dt;
    this.phaseTimer += dt;

    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = dx / dist;
    const ny = dy / dist;
    this.angle = Math.atan2(dy, dx);

    if (this.type === 'swarmer') {
      const weave = Math.sin(this.phaseTimer * 5.5) * 0.45;
      const wx = nx * Math.cos(weave) - ny * Math.sin(weave);
      const wy = nx * Math.sin(weave) + ny * Math.cos(weave);
      this.vx = wx * this.speed;
      this.vy = wy * this.speed;
    } else if (this.type === 'sniper') {
      // Maintain 280-400px distance
      if (dist > 390) {
        this.vx = nx * this.speed;
        this.vy = ny * this.speed;
      } else if (dist < 250) {
        this.vx = -nx * this.speed;
        this.vy = -ny * this.speed;
      } else {
        this.vx *= 0.9;
        this.vy *= 0.9;
      }

      this.fireTimer -= dt;
      if (this.fireTimer <= 0.65 && this.fireTimer > 0) {
        this.telegraph = 1 - this.fireTimer / 0.65;
      } else {
        this.telegraph = 0;
      }

      if (this.fireTimer <= 0) {
        this.fireTimer = 2.3;
        this.telegraph = 0;
        spawnProjectile(this.x + nx * 18, this.y + ny * 18, nx * 520, ny * 520, 'enemy', {
          radius: 5.5,
          damage: 18,
          color: '#ffb84d',
        });
      }
    } else if (this.type === 'orbiter') {
      const desired = 230;
      const radial = dist > desired + 30 ? 0.65 : dist < desired - 30 ? -0.65 : 0;
      const tx = -ny * this.orbitDir;
      const ty = nx * this.orbitDir;
      this.vx = (tx + nx * radial) * this.speed;
      this.vy = (ty + ny * radial) * this.speed;

      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = 1.65;
        const base = Math.atan2(dy, dx);
        for (let k = -1; k <= 1; k++) {
          const a = base + k * 0.24;
          spawnProjectile(this.x + Math.cos(a) * 18, this.y + Math.sin(a) * 18, Math.cos(a) * 260, Math.sin(a) * 260, 'enemy', {
            radius: 4.5,
            damage: 12,
            color: '#c084fc',
          });
        }
      }
    } else if (this.type === 'bomber') {
      this.vx = nx * this.speed;
      this.vy = ny * this.speed;
    } else if (this.type === 'boss') {
      this.vx = nx * this.speed;
      this.vy = ny * this.speed;
      this.fireTimer -= dt;
      this.spiralAngle += dt * 1.9;

      if (this.fireTimer <= 0) {
        this.patternIdx = (this.patternIdx + 1) % 3;
        if (this.patternIdx === 0 || this.patternIdx === 1) {
          // Radial spiral burst
          const count = 12;
          for (let i = 0; i < count; i++) {
            const a = this.spiralAngle + (i / count) * Math.PI * 2;
            spawnProjectile(this.x + Math.cos(a) * 42, this.y + Math.sin(a) * 42, Math.cos(a) * 240, Math.sin(a) * 240, 'enemy', {
              radius: 5.5,
              damage: 15,
              color: '#ff2e93',
            });
          }
          this.fireTimer = 0.65;
        } else {
          // Aimed 5-way fan
          const base = Math.atan2(dy, dx);
          for (let k = -2; k <= 2; k++) {
            const a = base + k * 0.16;
            spawnProjectile(this.x + Math.cos(a) * 42, this.y + Math.sin(a) * 42, Math.cos(a) * 340, Math.sin(a) * 340, 'enemy', {
              radius: 6,
              damage: 16,
              color: '#ffb84d',
            });
          }
          this.fireTimer = 1.05;
        }
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Sniper laser telegraph
    if (this.type === 'sniper' && this.telegraph > 0) {
      ctx.save();
      ctx.rotate(this.angle);
      ctx.strokeStyle = `rgba(255, 59, 92, ${0.25 + this.telegraph * 0.7})`;
      ctx.lineWidth = 1 + this.telegraph * 1.8;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(900, 0);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(this.type === 'boss' ? this.phaseTimer * 0.8 : this.angle);

    const drawColor = this.hitFlash > 0 ? '#ffffff' : this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = this.type === 'boss' ? 24 : 12;
    ctx.strokeStyle = drawColor;
    ctx.fillStyle = this.hitFlash > 0 ? 'rgba(255,255,255,0.4)' : 'rgba(14, 10, 24, 0.85)';
    ctx.lineWidth = this.type === 'boss' ? 3 : 2;

    if (this.type === 'swarmer') {
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(0, -10);
      ctx.lineTo(-13, 0);
      ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (this.type === 'sniper') {
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-12, -12);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (this.type === 'orbiter') {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * this.radius;
        const py = Math.sin(a) * this.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (this.type === 'bomber') {
      const pulse = 1 + Math.sin(this.phaseTimer * 8) * 0.08;
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? this.radius : this.radius * 0.68;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (this.type === 'boss') {
      // Outer rotating octagon + inner core
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * this.radius;
        const py = Math.sin(a) * this.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.rotate(-this.phaseTimer * 1.6);
      ctx.strokeStyle = '#ffb84d';
      ctx.beginPath();
      ctx.rect(-18, -18, 36, 36);
      ctx.stroke();
    }

    ctx.restore();
  }
}
