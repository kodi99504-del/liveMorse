const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,?'/!()&:;=+-_\"$@";
const patterns =
  ".- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --.. ----- .---- ..--- ...-- ....- ..... -.... --... ---.. ----. .-.-.- --..-- ..--.. .----. -..-. -.-.-- -.--. -.--.- .-... ---... -.-.-. -...- .-.-. -....- ..--.- .-..-. ...-..- .--.-.";
export const codes = Object.fromEntries(
  patterns.split(" ").map((p, i) => [characters[i], p]),
);
const alphabet = Object.fromEntries(
  Object.entries(codes).map(([c, p]) => [p, c]),
);

export function sequence(message) {
  const events = [];
  let gap = 0;
  for (const c of message.toUpperCase()) {
    if (/\s/.test(c)) {
      if (gap) gap = 7;
      continue;
    }
    for (const mark of codes[c] || "") {
      if (gap) events.push(-gap);
      events.push(mark === "." ? 1 : 3);
      gap = 1;
    }
    gap = 3;
  }
  return events;
}

export class Decoder {
  constructor(rate, options, send) {
    this.rate = rate;
    this.options = options;
    this.send = send;
    this.block = new Float32Array(Math.round(rate * 0.01));
    this.hop = Math.round(rate * 0.005);
    this.step = (this.hop * 1000) / rate;
    this.index = 0;
    this.time = this.edge = 0;
    this.unit = 1200 / (options.speed || 23);
    this.letterGaps = [];
    this.noise = 0.0001;
    this.peak = this.frequency = this.count = 0;
    this.on = this.space = false;
    this.pending = "";
    this.marks = [];
  }
  push(samples) {
    for (const sample of samples) {
      this.block[this.index++] = sample;
      if (this.index === this.block.length) {
        this.index = this.block.length - this.hop;
        this.time += this.step;
        this.analyze();
        this.block.copyWithin(0, this.hop);
      }
    }
  }
  power(hz) {
    const coefficient = 2 * Math.cos((2 * Math.PI * hz) / this.rate);
    let a = 0,
      b = 0;
    for (let i = 0; i < this.block.length; i++) {
      const next = this.block[i] + coefficient * a - b;
      b = a;
      a = next;
    }
    return (4 * (a * a + b * b - coefficient * a * b)) / this.block.length ** 2;
  }
  analyze() {
    const o = this.options;
    let energy = 0;
    for (const x of this.block) energy += x * x;
    energy /= this.block.length;
    let hz = o.hz || this.frequency;
    let power = hz ? this.power(hz) : 0;
    if (
      !o.hz &&
      energy > 1e-9 &&
      (!hz || power < energy * 0.85 || this.count % 5 === 0)
    ) {
      let best = 0,
        center = 300;
      for (let f = 300; f <= 3000; f += 50) {
        const p = this.power(f);
        if (p > best) {
          best = p;
          center = f;
        }
      }
      for (
        let f = Math.max(300, center - 40);
        f <= Math.min(3000, center + 40);
        f += 5
      ) {
        const p = this.power(f);
        if (p > power) {
          power = p;
          hz = f;
        }
      }
    }
    const level = Math.sqrt(power) * o.gain;
    const threshold = Math.max(
      10 ** (o.floor / 20),
      this.noise * 2.6,
      this.peak * 0.19,
    );
    const tone =
      level > threshold * (this.on ? 0.7 : 1) &&
      power > energy * (this.on ? 0.34 : 0.58);
    this.peak = Math.max(this.peak * 0.97, tone ? level : 0);
    if (!tone)
      this.noise += 0.045 * (Math.min(level, this.noise * 3) - this.noise);
    if (tone) this.frequency = hz;
    if (!o.calibrate) this.tick(tone);
    if (++this.count % 4 === 0)
      this.send({
        level: Math.sqrt(energy) * o.gain,
        hz: this.frequency,
        wpm: Math.round(1200 / this.unit),
        tone,
      });
  }
  wordDelay() {
    const limit = this.unit * this.options.word;
    if (this.letterGaps.length < 3) return limit;
    // A rolling median keeps a single hesitation from stretching later words.
    const sorted = [...this.letterGaps].sort((a, b) => a - b);
    const typical = sorted[Math.floor(sorted.length / 2)];
    return Math.min(limit * 1.2, Math.max(this.unit * 5, typical * 1.7));
  }
  tick(tone) {
    const elapsed = this.time - this.edge;
    if (this.on && !tone) {
      if (elapsed >= 15) {
        // A dash plus a letter gap can look exactly like a slower dot
        // plus an element gap. A shorter second mark resolves the tie.
        if (this.ambiguous) {
          const first = this.marks[0];
          if (elapsed < first * 0.56) {
            this.unit = Math.max(20, first / 3);
            this.show();
            this.finish();
          }
          this.ambiguous = false;
        }
        this.marks.push(elapsed);
        if (!this.options.speed) {
          const dot = elapsed > this.unit * 1.85 ? elapsed / 3 : elapsed;
          this.unit = this.seen ? this.unit * 0.85 + dot * 0.15 : dot;
          this.unit = Math.max(20, Math.min(240, this.unit));
        }
        this.show();
      }
    } else if (!this.on) {
      if (tone && this.marks.length && !this.seen && !this.options.speed) {
        const duration = this.marks[0];
        if (elapsed < duration * 0.56) this.unit = Math.max(20, duration / 3);
        else if (
          Math.abs(elapsed - duration) < duration * 0.32 &&
          duration < 270
        ) {
          this.ambiguous = true;
          this.unit = Math.min(240, duration);
        }
        this.show();
      }
      const acquiring =
        !this.options.speed &&
        !this.seen &&
        this.marks[0] > 90 &&
        this.marks[0] < 270;
      const wait =
        acquiring && !tone
          ? Math.max(this.unit * this.options.letter, this.marks[0] * 1.35)
          : this.unit * this.options.letter;
      if (this.pending && elapsed >= wait) this.finish();
      if (this.space && elapsed >= this.wordDelay()) {
        this.send({ text: " " });
        this.space = false;
      }
      if (tone && this.space && this.options.adaptiveSpacing) {
        this.letterGaps.push(elapsed);
        if (this.letterGaps.length > 7) this.letterGaps.shift();
        this.space = false;
      }
      if (tone && this.marks.length) this.seen = true;
    }
    if (tone !== this.on) {
      this.on = tone;
      this.edge = this.time;
    }
  }
  show() {
    this.pending = this.marks
      .map((d) => (d > this.unit * 1.85 ? "-" : "."))
      .join("");
    this.send({ pending: this.pending });
  }
  finish() {
    if (!this.pending) return;
    this.send({ text: alphabet[this.pending] || "�", code: this.pending });
    this.marks = [];
    this.pending = "";
    this.space = this.seen = true;
  }
}
