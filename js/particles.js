// Particle, shockwave ring, afterimage, and floating combat text engine

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.afterimages = [];
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.texts.length = 0;
    this.afterimages.length = 0;
  }

  burst(x, y, color, count = 14, speedMin = 80, speedMax = 320, size = 3, life = 0.45) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: size * (0.6 + Math.random() * 0.8),
        color,
        life: life * (0.7 + Math.random() * 0.6),
        maxLife: life,
        drag: 0.92,
      });
    }
  }

  spark(x, y, angle, color, count = 6) {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * 0.9;
      const speed = 140 + Math.random() * 240;
      const life = 0.2 + Math.random() * 0.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: 2.2,
        color,
        life,
        maxLife: life,
        drag: 0.9,
      });
    }
  }

  ring(x, y, maxRadius, color, duration = 0.35, lineWidth = 3) {
    this.rings.push({
      x,
      y,
      radius: 8,
      maxRadius,
      color,
      life: duration,
      maxLife: duration,
      lineWidth,
    });
  }

  text(x, y, label, color = '#eaf6ff', size = 13) {
    this.texts.push({
      x,
      y,
      vy: -42,
      label,
      color,
      size,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  afterimage(x, y, angle, color = '#5ce1e6') {
    this.afterimages.push({
      x,
      y,
      angle,
      color,
      life: 0.22,
      maxLife: 0.22,
    });
  }

  update(dt) {
    const dragPow = Math.pow(0.08, dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= dragPow;
      p.vy *= dragPow;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 8 + (r.maxRadius - 8) * (1 - Math.pow(1 - t, 3));
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.y += t.vy * dt;
      t.life -= dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= dt;
      if (a.life <= 0) this.afterimages.splice(i, 1);
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Afterimages
    for (const a of this.afterimages) {
      const alpha = (a.life / a.maxLife) * 0.45;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);
      ctx.strokeStyle = a.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-12, -10);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-12, 10);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Shockwave rings
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = r.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Floating combat text (normal blend for crispness)
    ctx.save();
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      const alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${t.size}px "Orbitron", sans-serif`;
      ctx.fillStyle = t.color;
      ctx.fillText(t.label, t.x, t.y);
    }
    ctx.restore();
  }
}
