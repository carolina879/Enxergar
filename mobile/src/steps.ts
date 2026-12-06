/**
 * Contador de passos simples usando o acelerômetro (valores em "g").
 * Serve para estimar quanto o usuário andou dentro de casa, onde não há GPS.
 */
export class StepDetector {
  private base = 1; // gravidade (filtro lento)
  private smooth = 0; // movimento (filtro rápido)
  private prev = 0;
  private lastStepMs = 0;

  constructor(private threshold = 0.12, private minIntervalMs = 280) {}

  /** Alimente com cada leitura. Retorna true quando um passo foi detectado. */
  push(x: number, y: number, z: number, tMs: number): boolean {
    const m = Math.sqrt(x * x + y * y + z * z);
    this.base = this.base * 0.95 + m * 0.05;
    this.smooth = this.smooth * 0.6 + (m - this.base) * 0.4;
    const rising = this.prev <= this.threshold && this.smooth > this.threshold;
    this.prev = this.smooth;
    if (rising && tMs - this.lastStepMs >= this.minIntervalMs) {
      this.lastStepMs = tMs;
      return true;
    }
    return false;
  }
}
