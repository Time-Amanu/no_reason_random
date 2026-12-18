// Deformable spring-mass background grid that ripples on blasts, dashes, and gravity wells

export class ReactiveGrid {
  constructor(width, height, spacing = 48) {
    this.spacing = spacing;
    this.resize(width, height);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.cols = Math.ceil(width / this.spacing) + 2;
    this.rows = Math.ceil(height / this.spacing) + 2;
    this.points = [];

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const bx = (c - 0.5) * this.spacing;
        const by = (r - 0.5) * this.spacing;
        this.points.push({ bx, by, x: bx, y: by, vx: 0, vy: 0 });
      }
    }
  }

  applyImpulse(cx, cy, radius, strength) {
    const r2 = radius * radius;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1 && d2 < r2) {
        const d = Math.sqrt(d2);
        const falloff = 1 - d / radius;
        const force = strength * falloff * falloff;
        p.vx += (dx / d) * force;
        p.vy += (dy / d) * force;
      }
    }
  }

  update(dt) {
    const stiffness = 140;
    const damping = Math.pow(0.06, dt);

    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      const ax = (p.bx - p.x) * stiffness;
      const ay = (p.by - p.y) * stiffness;
      p.vx = (p.vx + ax * dt) * damping;
      p.vy = (p.vy + ay * dt) * damping;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  draw(ctx, chronoFactor = 0) {
    ctx.save();
    ctx.lineWidth = 1;
    const baseAlpha = 0.065 + chronoFactor * 0.04;
    ctx.strokeStyle = chronoFactor > 0.2
      ? `rgba(92, 225, 230, ${baseAlpha + 0.03})`
      : `rgba(82, 165, 220, ${baseAlpha})`;

    ctx.beginPath();
    // Horizontal lines
    for (let r = 0; r < this.rows; r++) {
      const rowOffset = r * this.cols;
      for (let c = 0; c < this.cols - 1; c++) {
        const p1 = this.points[rowOffset + c];
        const p2 = this.points[rowOffset + c + 1];
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    // Vertical lines
    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows - 1; r++) {
        const p1 = this.points[r * this.cols + c];
        const p2 = this.points[(r + 1) * this.cols + c];
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}
