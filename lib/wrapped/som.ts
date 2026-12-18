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
// • A trilha é animada desde o 1º slide (124 BPM, bumbo em todo tempo, palma,
//   baixo no contratempo, arpejo e sidechain). `intensidade(0..1)` abre o
//   filtro e engrossa o chimbal conforme a história avança: ela "cresce" até
//   o último slide.
// ─────────────────────────────────────────────────────────────────────────────

const CHAVE = 'sora-wrapped-som';

type Paleta = 'financas' | 'grow';

// Progressões (MIDI), um acorde por compasso, no clichê que mais anima:
// I – V – vi – IV, com nona pra brilhar. `raiz` é a nota do baixo.
type Acorde = { raiz: number; notas: number[] };
const PROGRESSOES: Record<Paleta, Acorde[]> = {
  financas: [
    { raiz: 36, notas: [60, 64, 67, 74] }, // C add9
    { raiz: 43, notas: [59, 62, 67, 69] }, // G
    { raiz: 45, notas: [57, 60, 64, 71] }, // Am
    { raiz: 41, notas: [57, 60, 65, 67] }, // F add9
  ],
  grow: [
    { raiz: 38, notas: [62, 66, 69, 76] }, // D add9
    { raiz: 45, notas: [61, 64, 69, 71] }, // A
    { raiz: 47, notas: [59, 62, 66, 73] }, // Bm
    { raiz: 43, notas: [59, 62, 67, 69] }, // G
  ],
};

// 124 BPM, batida "quatro no chão" (house/pop): animado sem cansar.
const BPM = 124;
const SEMICOLCHEIA = 60 / BPM / 4;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

class SomWrapped {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musica!: GainNode;
  private filtro!: BiquadFilterNode;
  /** Harmonia (pad, baixo, arpejo): "respira" a cada bumbo (sidechain). */
  private harm!: GainNode;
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
    this.filtro.frequency.value = 2400;
    this.filtro.Q.value = 0.7;
    this.musica.connect(this.filtro).connect(this.master);
    this.harm = ctx.createGain();
    this.harm.connect(this.musica);

    this.efeitos = ctx.createGain();
    this.efeitos.gain.value = 0.55;
    this.efeitos.connect(this.master);

    // Eco em colcheia pontuada pro arpejo (brilho sem reverb pesado).
    this.eco = ctx.createDelay(1);
    this.eco.delayTime.value = SEMICOLCHEIA * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const molhado = ctx.createGain(); molhado.gain.value = 0.35;
    this.eco.connect(fb).connect(this.eco);
    this.eco.connect(molhado).connect(this.harm);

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
    this.musica.gain.linearRampToValueAtTime(0.6, t + 0.8);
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
    this.filtro.frequency.setTargetAtTime(2400 + this.nivel * 7000, this.ctx.currentTime, 0.5);
  }

  private agendar() {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.proxima < ctx.currentTime + 0.2) {
      this.tocarPasso(this.passo, this.proxima);
      this.proxima += SEMICOLCHEIA;
      this.passo = (this.passo + 1) % 64; // 4 compassos, um acorde em cada
    }
  }

  private tocarPasso(passo: number, t: number) {
    const acorde = PROGRESSOES[this.paleta][Math.floor(passo / 16) % 4];
    const p = passo % 16;
    const n = this.nivel;

    // Bateria: bumbo em todo tempo, palma no 2 e no 4, chimbal no contratempo.
    if (p % 4 === 0) { this.bumbo(t); this.respirar(t); }
    if (p === 4 || p === 12) this.palma(t);
    if (p % 4 === 2) this.chimbal(t, 0.07, 0.05);
    else if (n > 0.4 && p % 2 === 1) this.chimbal(t, 0.03, 0.03);      // semicolcheias depois do meio
    if (n > 0.7 && p === 14) this.chimbal(t, 0.06, 0.22);              // chimbal aberto no fim

    // Baixo no contratempo (o "pulo" do house) + nota de passagem.
    if (p % 4 === 2) this.baixo(hz(acorde.raiz + (p === 14 && passo % 32 >= 16 ? 12 : 0)), t);
    // Pad: acorde a cada compasso, cortado pelo sidechain.
    if (p === 0) for (const nota of acorde.notas) this.pad(hz(nota), t, SEMICOLCHEIA * 16);
    // Arpejo em semicolcheias, oitava acima, subindo e descendo.
    const ordem = [0, 1, 2, 3, 2, 1, 2, 3];
    const nota = acorde.notas[ordem[p % 8] % acorde.notas.length] + 12;
    this.pluck(hz(nota), t, (p % 4 === 0 ? 0.05 : 0.032) + n * 0.02);
  }

  /** Sidechain: a harmonia abaixa no bumbo e volta (o "bombear" da música eletrônica). */
  private respirar(t: number) {
    const g = this.harm.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.3, t);
    g.linearRampToValueAtTime(1, t + SEMICOLCHEIA * 3);
  }

  private pad(f: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.04);
    g.gain.setValueAtTime(0.03, t + dur - 0.05);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.15);
    g.connect(this.harm);
    for (const det of [-9, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      o.connect(lp).connect(g);
      o.start(t); o.stop(t + dur + 0.2);
    }
  }

  private pluck(f: number, t: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5200, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(lp).connect(g); g.connect(this.harm); g.connect(this.eco);
    o.start(t); o.stop(t + 0.22);
  }

  private baixo(f: number, t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6;
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.13, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + SEMICOLCHEIA * 1.9);
    o.connect(lp).connect(g); sub.connect(g); g.connect(this.harm);
    o.start(t); sub.start(t); o.stop(t + SEMICOLCHEIA * 2); sub.stop(t + SEMICOLCHEIA * 2);
  }

  private bumbo(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g).connect(this.musica);
    o.start(t); o.stop(t + 0.36);
    // estalo do ataque (o "punch")
    if (this.ruido) {
      const s = ctx.createBufferSource(); s.buffer = this.ruido;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
      const gc = ctx.createGain();
      gc.gain.setValueAtTime(0.08, t);
      gc.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
      s.connect(hp).connect(gc).connect(this.musica);
      s.start(t, Math.random() * 0.5, 0.02);
    }
  }

  private palma(t: number) {
    if (!this.ruido) return;
    const ctx = this.ctx!;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
    const g = ctx.createGain();
    // três estalos rápidos + cauda: soa como palmas, não como ruído
    g.gain.setValueAtTime(0, t);
    [0, 0.011, 0.022].forEach((d) => { g.gain.setValueAtTime(0.16, t + d); g.gain.exponentialRampToValueAtTime(0.03, t + d + 0.009); });
    g.gain.setValueAtTime(0.13, t + 0.033);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    const s = ctx.createBufferSource(); s.buffer = this.ruido;
    s.connect(bp).connect(g).connect(this.musica);
    s.start(t, Math.random() * 0.5, 0.22);
  }

  private chimbal(t: number, vol: number, dur: number) {
    if (!this.ruido) return;
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.ruido;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(hp).connect(g).connect(this.musica);
    s.start(t, Math.random() * 0.5, dur + 0.02);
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
