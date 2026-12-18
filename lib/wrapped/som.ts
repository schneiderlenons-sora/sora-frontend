// ─────────────────────────────────────────────────────────────────────────────
// Sora Wrapped — trilha e efeitos sonoros, sintetizados na hora (Web Audio).
//
// Nada é baixado: a música é um loop gerado (pad + arpejo + baixo + batida
// leve) e os efeitos (passar slide, contar número, revelar, brilho do final)
// são osciladores e ruído. Custa ~0 KB de rede e quase nada de CPU.
//
// Regras:
// • O navegador só deixa tocar depois de um toque: `desbloquear()` é chamado
//   no clique que abre o Wrapped e em todo toque do player.
// • Som ligado por padrão (é uma retrospectiva, como os Stories), com botão de
//   mudo bem visível; a escolha fica salva no aparelho.
// • Aba em segundo plano → o contexto é suspenso (o agendador do navegador fica
//   lento lá e as notas sairiam amontoadas).
// • `intensidade(0..1)` abre o filtro e liga a percussão conforme a história
//   avança: a música "cresce" até o último slide.
// ─────────────────────────────────────────────────────────────────────────────

const CHAVE = 'sora-wrapped-som';

type Paleta = 'financas' | 'grow';

// Progressões (MIDI). Finanças: luminosa, maior. Grow: mais sonhadora.
const PROGRESSOES: Record<Paleta, number[][]> = {
  financas: [
    [53, 57, 60, 64, 67], // Fmaj9
    [57, 60, 64, 67],     // Am7
    [50, 53, 57, 60, 64], // Dm9
    [55, 59, 62, 65, 69], // G9
  ],
  grow: [
    [52, 55, 59, 62, 66], // Em9
    [48, 52, 55, 59, 62], // Cmaj9
    [55, 59, 62, 66],     // Gmaj7
    [50, 54, 57, 61, 64], // Dmaj9
  ],
};

const BPM = 96;
const SEMICOLCHEIA = 60 / BPM / 4;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

class SomWrapped {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musica!: GainNode;
  private filtro!: BiquadFilterNode;
  private efeitos!: GainNode;
  private eco!: DelayNode;
  private ruido: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private passo = 0;
  private proxima = 0;
  private paleta: Paleta = 'financas';
  private nivel = 0;
  private ultimoTick = 0;
  private ouvindoVisibilidade = false;

  /** O usuário quer som? (padrão: sim) */
  get ligado(): boolean {
    if (typeof window === 'undefined') return false;
    try { return localStorage.getItem(CHAVE) !== '0'; } catch { return true; }
  }

  setLigado(v: boolean) {
    try { localStorage.setItem(CHAVE, v ? '1' : '0'); } catch { /* modo privado */ }
    if (!this.ctx) { if (v) this.desbloquear(); return; }
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(v ? 0.9 : 0, t, 0.08);
  }

  /** Cria/retoma o contexto. Chamar dentro de um toque/clique. */
  desbloquear() {
    if (typeof window === 'undefined' || !this.ligado) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.montarGrafo();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (!this.ouvindoVisibilidade) {
      this.ouvindoVisibilidade = true;
      document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    }
  }

  private aoMudarVisibilidade = () => {
    if (!this.ctx) return;
    if (document.hidden) this.ctx.suspend().catch(() => {});
    else if (this.timer) this.ctx.resume().catch(() => {});
  };

  private montarGrafo() {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    // Compressor suave: segura picos quando efeito e música coincidem.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);

    this.musica = ctx.createGain();
    this.musica.gain.value = 0;
    this.filtro = ctx.createBiquadFilter();
    this.filtro.type = 'lowpass';
    this.filtro.frequency.value = 900;
    this.filtro.Q.value = 0.7;
    this.musica.connect(this.filtro).connect(this.master);

    this.efeitos = ctx.createGain();
    this.efeitos.gain.value = 0.55;
    this.efeitos.connect(this.master);

    // Eco em colcheia pontuada pro arpejo (brilho sem reverb pesado).
    this.eco = ctx.createDelay(1);
    this.eco.delayTime.value = SEMICOLCHEIA * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const molhado = ctx.createGain(); molhado.gain.value = 0.35;
    this.eco.connect(fb).connect(this.eco);
    this.eco.connect(molhado).connect(this.filtro);

    const n = ctx.sampleRate;
    this.ruido = ctx.createBuffer(1, n, n);
    const d = this.ruido.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  // ─── Música ────────────────────────────────────────────────────────────────
  iniciarMusica(paleta: Paleta) {
    this.desbloquear();
    if (!this.ctx) return;
    this.paleta = paleta;
    if (this.timer) return;
    this.passo = 0;
    this.proxima = this.ctx.currentTime + 0.12;
    const t = this.ctx.currentTime;
    this.musica.gain.cancelScheduledValues(t);
    this.musica.gain.setValueAtTime(0, t);
    this.musica.gain.linearRampToValueAtTime(0.5, t + 2.5);
    this.timer = setInterval(() => this.agendar(), 40);
  }

  pararMusica() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musica.gain.cancelScheduledValues(t);
    this.musica.gain.setTargetAtTime(0, t, 0.25);
  }

  /** 0 = começo da história, 1 = último slide. */
  intensidade(n: number) {
    this.nivel = Math.max(0, Math.min(1, n));
    if (!this.ctx) return;
    this.filtro.frequency.setTargetAtTime(900 + this.nivel * 3600, this.ctx.currentTime, 0.6);
  }

  private agendar() {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.proxima < ctx.currentTime + 0.2) {
      this.tocarPasso(this.passo, this.proxima);
      this.proxima += SEMICOLCHEIA;
      this.passo = (this.passo + 1) % 128; // 8 compassos: 4 acordes × 2
    }
  }

  private tocarPasso(passo: number, t: number) {
    const prog = PROGRESSOES[this.paleta];
    const acorde = prog[Math.floor(passo / 32) % prog.length];
    const noCompasso = passo % 16;

    // Pad: a cada troca de acorde.
    if (passo % 32 === 0) for (const nota of acorde) this.pad(hz(nota), t, SEMICOLCHEIA * 32);
    // Baixo: tempo 1 e 3.
    if (noCompasso === 0 || noCompasso === 8) this.baixo(hz(acorde[0] - 12), t);
    // Arpejo em colcheias, sobe e desce pelo acorde uma oitava acima.
    if (passo % 2 === 0) {
      const ordem = [0, 1, 2, 3, 4, 3, 2, 1];
      const nota = acorde[ordem[(passo / 2) % ordem.length] % acorde.length] + 12;
      this.pluck(hz(nota), t, 0.05 + this.nivel * 0.03);
    }
    // Percussão entra a partir de ~30% da história.
    if (this.nivel > 0.28 && (noCompasso === 0 || noCompasso === 8)) this.bumbo(t);
    if (this.nivel > 0.5 && noCompasso % 4 === 2) this.chimbal(t);
  }

  private pad(f: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.028, t + 0.9);
    g.gain.setValueAtTime(0.028, t + dur - 0.6);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.8);
    g.connect(this.musica);
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
      o.connect(lp).connect(g);
      o.start(t); o.stop(t + dur + 0.9);
    }
  }

  private pluck(f: number, t: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g); g.connect(this.musica); g.connect(this.eco);
    o.start(t); o.stop(t + 0.5);
  }

  private baixo(f: number, t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + SEMICOLCHEIA * 7);
    o.connect(g).connect(this.musica);
    o.start(t); o.stop(t + SEMICOLCHEIA * 8);
  }

  private bumbo(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.musica);
    o.start(t); o.stop(t + 0.32);
  }

  private chimbal(t: number) {
    if (!this.ruido) return;
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.ruido;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 8000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(hp).connect(g).connect(this.musica);
    s.start(t, Math.random() * 0.5, 0.06);
  }

  // ─── Efeitos ───────────────────────────────────────────────────────────────
  private pronto() { return !!this.ctx && this.ctx.state === 'running' && this.ligado; }

  /** Passar de slide: sopro de ruído filtrado subindo. */
  whoosh() {
    if (!this.pronto() || !this.ruido) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.ruido;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + 0.32);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    s.connect(bp).connect(g).connect(this.efeitos);
    s.start(t, Math.random() * 0.4, 0.5);
  }

  /** Número contando: blip curto que sobe de tom com o progresso (0..1). */
  tick(progresso: number) {
    if (!this.pronto()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    if (t - this.ultimoTick < 0.055) return;
    this.ultimoTick = t;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.value = 700 + progresso * 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g).connect(this.efeitos);
    o.start(t); o.stop(t + 0.05);
  }

  /** O número chegou: sino (parciais inarmônicas curtas). */
  revelar() {
    if (!this.pronto()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    const base = this.paleta === 'grow' ? 659.25 : 783.99;
    [[1, 0.16], [2.01, 0.07], [3.02, 0.035], [4.17, 0.02]].forEach(([mult, vol]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = base * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4 / mult);
      o.connect(g); g.connect(this.efeitos); g.connect(this.eco);
      o.start(t); o.stop(t + 1.5);
    });
  }

  /** Item de lista entrando (ranking): nota da escala, `i` sobe o tom. */
  pop(i = 0) {
    if (!this.pronto()) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    const escala = [0, 2, 4, 7, 9, 12, 14];
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.value = hz(72 + escala[i % escala.length]);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(this.efeitos);
    o.start(t); o.stop(t + 0.3);
  }

  /** Final: arpejo de brilho subindo. */
  brilho() {
    if (!this.pronto()) return;
    const ctx = this.ctx!, t0 = ctx.currentTime;
    [72, 76, 79, 84, 88, 91].forEach((n, i) => {
      const t = t0 + i * 0.07;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(n);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g); g.connect(this.efeitos); g.connect(this.eco);
      o.start(t); o.stop(t + 1);
    });
  }

  /** Fecha tudo (sair do Wrapped). */
  encerrar() {
    this.pararMusica();
    const ctx = this.ctx;
    if (!ctx) return;
    setTimeout(() => { if (!this.timer) ctx.suspend().catch(() => {}); }, 900);
  }
}

let instancia: SomWrapped | null = null;
/** Um só motor por aba. */
export function som(): SomWrapped {
  if (!instancia) instancia = new SomWrapped();
  return instancia;
}
