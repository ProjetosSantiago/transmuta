// Camada de serviço: CHD v5 (formato do MAME). Lê CD e DVD; grava com compressão deflate
const Chd = (() => {
  const ler = async (b, i, f) => new Uint8Array(await b.slice(i, f).arrayBuffer());
  const num = (b, p, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p+i]; return v; };
  const poe = (b, p, n, v) => { for (let i = n - 1; i >= 0; i--) { b[p+i] = v % 256; v = Math.floor(v / 256); } };
  const txt = s => new TextEncoder().encode(s);
  const crc16 = d => { let c = 0xffff; for (const x of d) { let t = (c >> 8) ^ x; t ^= t >> 4; c = ((c << 8) ^ (t << 12) ^ (t << 5) ^ t) & 0xffff; } return c; };
  const trocar = d => { for (let i = 0; i + 1 < d.length; i += 2) { const t = d[i]; d[i] = d[i+1]; d[i+1] = t; } };

  function sha1(){
    let h = [0x67452301,0xEFCDAB89,0x98BADCFE,0x10325476,0xC3D2E1F0], total = 0, n = 0;
    const buf = new Uint8Array(64), w = new Int32Array(80), rot = (x, k) => x << k | x >>> (32 - k);
    const bloco = () => {
      for (let i = 0; i < 80; i++) w[i] = i < 16 ? buf[i*4] << 24 | buf[i*4+1] << 16 | buf[i*4+2] << 8 | buf[i*4+3] : rot(w[i-3] ^ w[i-8] ^ w[i-14] ^ w[i-16], 1);
      let [a,b,c,d,e] = h;
      for (let i = 0; i < 80; i++) {
        const f = i < 20 ? (b & c | ~b & d) + 0x5A827999 : i < 40 ? (b ^ c ^ d) + 0x6ED9EBA1 : i < 60 ? (b & c | b & d | c & d) - 0x70E44324 : (b ^ c ^ d) - 0x359D3E2A;
        const t = rot(a, 5) + f + e + w[i] | 0; e = d; d = c; c = rot(b, 30); b = a; a = t;
      }
      h = [a,b,c,d,e].map((v, i) => h[i] + v | 0);
    };
    const por = x => { buf[n++] = x; if (n === 64) { bloco(); n = 0; } };
    return {
      add(d){ total += d.length; for (let i = 0; i < d.length; i++) por(d[i]); return this; },
      fim(){ const bits = new Uint8Array(8), r = new Uint8Array(20); poe(bits, 0, 8, total * 8); por(128); while (n !== 56) por(0); bits.forEach(por); h.forEach((v, i) => poe(r, i*4, 4, v >>> 0)); return r; }
    };
  }

  function bits(d){
    let p = 0;
    const r = {
      ver(n){ let v = 0; for (let i = 0; i < n; i++) v = v * 2 + ((d[(p+i) >> 3] >> (7 - ((p+i) & 7))) & 1); return v; },
      ler(n){ const v = r.ver(n); p += n; return v; },
      sinal(n){ const v = r.ler(n); return n && v >= 2 ** (n-1) ? v - 2 ** n : v; },
      pular(n){ p += n; }, alinhar(){ p = (p + 7) & ~7; }, get byte(){ return (p + 7) >> 3; }
    };
    return r;
  }
  // Huffman canônico do MAME
  function arvore(tam, max){
    const hist = Array(33).fill(0); tam.forEach(t => hist[t]++);
    for (let l = 32, ini = 0; l > 0; l--) { const prox = (ini + hist[l]) >> 1; hist[l] = ini; ini = prox; }
    const tab = new Int32Array(1 << max);
    tam.forEach((t, s) => { if (t) { const c = hist[t]++ << (max - t); tab.fill(s << 6 | t, c, c + (1 << (max - t))); } });
    return b => { const v = tab[b.ver(max)]; b.pular(v & 63); return v >> 6; };
  }
  function huff(d, n){
    const b = bits(d), peq = Array(24).fill(0);
    peq[0] = b.ler(3);
    const ini = b.ler(3) + 1;
    for (let i = 1, c = 0; i < 24; i++) if (i >= ini && c !== 7) { c = b.ler(3); peq[i] = c === 7 ? 0 : c; }
    const dp = arvore(peq, 6), tam = [];
    for (let ult = 0; tam.length < 256;) {
      const v = dp(b);
      if (v) tam.push(ult = v - 1);
      else { let c = b.ler(3) + 2; if (c === 9) c += b.ler(8); while (c-- && tam.length < 256) tam.push(ult); }
    }
    const dec = arvore(tam, 16), r = new Uint8Array(n);
    for (let i = 0; i < n; i++) r[i] = dec(b);
    return r;
  }

  // LZMA sem cabeçalho (lc=3, lp=0, pb=2), como o chdman grava
  function lzma(d, n){
    const out = new Uint8Array(n), novo = k => new Uint16Array(k).fill(1024);
    let p = 5, faixa = 0xffffffff, cod = num(d, 1, 4);
    const norm = () => { if (faixa < 16777216) { faixa = (faixa * 256) >>> 0; cod = (cod * 256 + (d[p++] || 0)) >>> 0; } };
    const bit = (t, i) => {
      norm();
      const lim = (faixa >>> 11) * t[i];
      if (cod < lim) { faixa = lim; t[i] += (2048 - t[i]) >> 5; return 0; }
      faixa -= lim; cod -= lim; t[i] -= t[i] >> 5; return 1;
    };
    const direto = k => { let r = 0; while (k--) { norm(); faixa >>>= 1; const b = cod >= faixa ? 1 : 0; if (b) cod -= faixa; r = r * 2 + b; } return r; };
    const arv = (t, k) => { let m = 1; for (let i = 0; i < k; i++) m = m * 2 + bit(t, m); return m - (1 << k); };
    const rev = (t, base, k) => { let m = 1, r = 0; for (let i = 0; i < k; i++) { const b = bit(t, base + m); m = m * 2 + b; r |= b << i; } return r; };
    const lit = novo(0x300 << 3), ehM = novo(192), ehR = novo(12), g0 = novo(12), g1 = novo(12), g2 = novo(12), longo = novo(192);
    const slot = [0,1,2,3].map(() => novo(64)), esp = novo(115), alinh = novo(16);
    const comp = () => ({c:novo(2), baixo:[0,1,2,3].map(() => novo(8)), medio:[0,1,2,3].map(() => novo(8)), alto:novo(256)});
    const cm = comp(), cr = comp();
    const tamanho = (l, ps) => !bit(l.c, 0) ? arv(l.baixo[ps], 3) : !bit(l.c, 1) ? 8 + arv(l.medio[ps], 3) : 16 + arv(l.alto, 8);
    let est = 0, r0 = 0, r1 = 0, r2 = 0, r3 = 0, o = 0;
    while (o < n) {
      const ps = o & 3;
      if (!bit(ehM, est * 16 + ps)) {
        const base = ((o ? out[o-1] : 0) >> 5) * 0x300;
        let s = 1;
        if (est >= 7) {
          let m = out[o - r0 - 1];
          while (s < 256) { const mb = (m >> 7) & 1; m <<= 1; const b = bit(lit, base + ((1 + mb) << 8) + s); s = s * 2 + b; if (b !== mb) break; }
        }
        while (s < 256) s = s * 2 + bit(lit, base + s);
        out[o++] = s;
        est = est < 4 ? 0 : est < 10 ? est - 3 : est - 6;
        continue;
      }
      let len;
      if (bit(ehR, est)) {
        if (!bit(g0, est)) {
          if (!bit(longo, est * 16 + ps)) { est = est < 7 ? 9 : 11; out[o] = out[o - r0 - 1]; o++; continue; }
        } else {
          let x;
          if (!bit(g1, est)) x = r1;
          else { if (!bit(g2, est)) x = r2; else { x = r3; r3 = r2; } r2 = r1; }
          r1 = r0; r0 = x;
        }
        len = tamanho(cr, ps); est = est < 7 ? 8 : 11;
      } else {
        r3 = r2; r2 = r1; r1 = r0;
        len = tamanho(cm, ps); est = est < 7 ? 7 : 10;
        const s = arv(slot[Math.min(len, 3)], 6);
        if (s < 4) r0 = s;
        else {
          const k = (s >> 1) - 1;
          r0 = (2 | (s & 1)) * 2 ** k;
          r0 += s < 14 ? rev(esp, r0 - s - 1, k) : direto(k - 4) * 16 + rev(alinh, 0, 4);
        }
      }
      if (r0 >= o) throw new Error('dados LZMA corrompidos');
      for (len += 2; len-- && o < n; o++) out[o] = out[o - r0 - 1];
    }
    return out;
  }

  // Quadros FLAC estéreo de 16 bits
  function flac(d, n, grande){
    const b = bits(d), out = new Uint8Array(n);
    let o = 0;
    while (o < n) {
      if (b.ler(14) !== 0x3ffe) throw new Error('dados FLAC corrompidos');
      b.pular(2);
      const cb = b.ler(4), taxa = b.ler(4), canais = b.ler(4); b.pular(4);
      let x = b.ler(8); while (x & 128 && x & 64) { b.pular(8); x = (x << 1) & 255; }
      const tam = cb === 1 ? 192 : cb < 6 ? 576 << (cb - 2) : cb === 6 ? b.ler(8) + 1 : cb === 7 ? b.ler(16) + 1 : 256 << (cb - 8);
      if (taxa === 12) b.pular(8); else if (taxa > 12) b.pular(16);
      b.pular(8);
      const ch = [0,1].map(c => {
        let bps = 16 + ((canais === 8 && c) || (canais === 9 && !c) || (canais === 10 && c) ? 1 : 0);
        b.pular(1); const tipo = b.ler(6);
        let perd = 0; if (b.ler(1)) { perd = 1; while (!b.ler(1)) perd++; }
        bps -= perd;
        const s = new Array(tam);
        if (tipo === 0) s.fill(b.sinal(bps));
        else if (tipo === 1) for (let i = 0; i < tam; i++) s[i] = b.sinal(bps);
        else {
          const lpc = tipo >= 32, ordem = lpc ? tipo - 31 : tipo - 8;
          for (let i = 0; i < ordem; i++) s[i] = b.sinal(bps);
          let coef = [[],[1],[2,-1],[3,-3,1],[4,-6,4,-1]][ordem], desl = 0;
          if (lpc) { const prec = b.ler(4) + 1; desl = b.sinal(5); coef = Array.from({length:ordem}, () => b.sinal(prec)); }
          const met = b.ler(2), pb = met ? 5 : 4, po = b.ler(4);
          let i = ordem;
          for (let q = 0; q < 1 << po; q++) {
            const k = b.ler(pb), fim = (tam >> po) * (q + 1), esc = k === (1 << pb) - 1, cru = esc ? b.ler(5) : 0;
            for (; i < fim; i++) {
              let r;
              if (esc) r = b.sinal(cru);
              else { let u = 0; while (!b.ler(1)) u++; const v = u * 2 ** k + b.ler(k); r = v % 2 ? -(v + 1) / 2 : v / 2; }
              let soma = 0; for (let j = 0; j < ordem; j++) soma += coef[j] * s[i-1-j];
              s[i] = r + Math.floor(soma / 2 ** desl);
            }
          }
        }
        return perd ? s.map(v => v * 2 ** perd) : s;
      });
      b.alinhar(); b.pular(16);
      for (let i = 0; i < tam && o < n; i++) {
        let l = ch[0][i], r = ch[1][i];
        if (canais === 8) r = l - r;
        else if (canais === 9) l += r;
        else if (canais === 10) { const m = l * 2 + (r & 1); l = (m + r) >> 1; r = (m - r) >> 1; }
        for (const v of [l, r]) { out[o + (grande ? 1 : 0)] = v; out[o + (grande ? 0 : 1)] = v >> 8; o += 2; }
      }
    }
    return out;
  }

  async function descomprimir(codec, d, n){
    if (codec === 'zlib') return Roms.inflar(new Blob([d]), n);
    if (codec === 'lzma') return lzma(d, n);
    if (codec === 'huff') return huff(d, n);
    if (codec === 'flac') return flac(d.subarray(1), n, d[0] === 66);
    if (codec === 'zstd') {
      try { return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('zstd'))).arrayBuffer()); }
      catch {
        // navegadores sem zstd nativo usam a biblioteca fzstd
        if (window.fzstd) return window.fzstd.decompress(d);
        throw new Error('não foi possível carregar o descompactador zstd; confira a internet');
      }
    }
    throw new Error('compressão CHD não suportada: ' + codec);
  }
  // Codecs de CD: devolve quadros de 2448 bytes (o subcanal não é usado)
  async function hunk(codec, d, n){
    if (!codec.startsWith('cd')) return descomprimir(codec, d, n);
    const q = n / 2448, r = new Uint8Array(n);
    let base, ecc = null;
    if (codec === 'cdfl') base = flac(d, q * 2352, true);
    else {
      const e = (q + 7) >> 3, c = n < 65536 ? 2 : 3;
      ecc = d.subarray(0, e);
      base = await descomprimir({cdzl:'zlib', cdlz:'lzma', cdzs:'zstd'}[codec], d.subarray(e + c, e + c + num(d, e, c)), q * 2352);
    }
    for (let i = 0; i < q; i++) {
      const s = r.subarray(i * 2448, i * 2448 + 2352);
      s.set(base.subarray(i * 2352, (i+1) * 2352));
      if (ecc && ecc[i >> 3] & (1 << (i & 7))) Roms.eccSetor(s);
    }
    return r;
  }

  async function abrir(arq){
    const h = await ler(arq, 0, 124), s = (p, n) => String.fromCharCode(...h.subarray(p, p + n));
    if (s(0, 8) !== 'MComprHD' || num(h, 12, 4) !== 5) throw new Error('CHD inválido ou de versão antiga (só v5)');
    if (h.subarray(104, 124).some(x => x)) throw new Error('CHD que depende de um arquivo “pai” não é suportado');
    if (num(h, 40, 8) >= arq.size || num(h, 48, 8) >= arq.size) throw new Error('CHD incompleto ou corrompido');
    const c = {arq, codecs:[0,1,2,3].map(i => s(16 + i*4, 4)), total:num(h, 32, 8), mapa:num(h, 40, 8), hb:num(h, 56, 4), meta:[]};
    for (let p = num(h, 48, 8); p;) {
      const m = await ler(arq, p, p + 16), tam = num(m, 5, 3);
      c.meta.push({tag:String.fromCharCode(...m.subarray(0, 4)), texto:new TextDecoder().decode(await ler(arq, p + 16, p + 16 + tam)).replace(/\0/g,'')});
      p = num(m, 8, 8);
    }
    c.dvd = c.meta.some(m => m.tag === 'DVD ');
    c.faixas = c.meta.filter(m => m.tag === 'CHT2' || m.tag === 'CHTR' || m.tag === 'CHGD').map(m => Object.fromEntries(m.texto.trim().split(/\s+/).map(x => x.split(':'))));
    c.gd = c.meta.some(m => m.tag === 'CHGD');
    if (!c.dvd && !c.faixas.length) throw new Error('este CHD não é de CD, DVD nem GD-ROM');
    return c;
  }

  async function mapa(c){
    const n = Math.ceil(c.total / c.hb);
    if (c.codecs[0] === '\0\0\0\0') {
      const m = await ler(c.arq, c.mapa, c.mapa + n * 4);
      return Array.from({length:n}, (_, i) => ({tipo:4, pos:num(m, i*4, 4) * c.hb, tam:c.hb}));
    }
    const h = await ler(c.arq, c.mapa, c.mapa + 16), b = bits(await ler(c.arq, c.mapa + 16, c.mapa + 16 + num(h, 0, 4)));
    const tam = [];
    while (tam.length < 16) {
      let v = b.ler(4), rep = 1;
      if (v === 1) { v = b.ler(4); if (v !== 1) rep = b.ler(4) + 3; }
      while (rep--) tam.push(v);
    }
    const dec = arvore(tam, 8), tipos = [];
    for (let i = 0, ult = 0, rep = 0; i < n; i++) {
      if (rep) rep--;
      else { const v = dec(b); if (v === 7) rep = 2 + dec(b); else if (v === 8) { rep = 18 + (dec(b) << 4); rep += dec(b); } else ult = v; }
      tipos.push(ult);
    }
    let pos = num(h, 4, 6), proprio = 0;
    const cru = new Uint8Array(n * 12);
    const res = tipos.map((t, i) => {
      let e = {tipo:t, pos, tam:0, crc:0};
      if (t < 4) { e.tam = b.ler(h[12]); pos += e.tam; e.crc = b.ler(16); }
      else if (t === 4) { e.tam = c.hb; pos += c.hb; e.crc = b.ler(16); }
      else if (t === 5 || t === 9 || t === 10) { proprio = t === 5 ? b.ler(h[13]) : proprio + (t === 10 ? 1 : 0); e = {tipo:5, pos:proprio, tam:0, crc:0}; }
      else throw new Error('CHD com referência a arquivo “pai” não é suportado');
      cru[i*12] = e.tipo; poe(cru, i*12+1, 3, e.tam); poe(cru, i*12+4, 6, e.pos); poe(cru, i*12+10, 2, e.crc);
      return e;
    });
    if (crc16(cru) !== num(h, 10, 2)) throw new Error('CHD corrompido (mapa)');
    return res;
  }

  // Entrega os hunks na ordem
  async function cada(c, usar){
    const m = await mapa(c);
    const obter = async i => {
      const e = m[i];
      if (e.tipo === 5) { if (e.pos >= i) throw new Error('CHD corrompido'); return obter(e.pos); }
      if (!e.pos) return new Uint8Array(c.hb);
      const d = await ler(c.arq, e.pos, e.pos + e.tam), r = e.tipo === 4 ? d : await hunk(c.codecs[e.tipo], d, c.hb);
      if (e.crc !== undefined && crc16(r) !== e.crc) throw new Error('CHD corrompido (verificação falhou)');
      return r;
    };
    for (let i = 0; i < m.length; i++) await usar(await obter(i));
  }

  // CHD -> {iso} ou {bin, cue(nome)}
  async function extrair(c){
    const o = Roms.saida();
    if (c.dvd) {
      let resta = c.total;
      await cada(c, d => { o.add(d.slice(0, resta)); resta -= Math.min(resta, d.length); });
      return {iso:o.blob()};
    }
    const tipos = {MODE1_RAW:[2352,'MODE1/2352'], MODE2_RAW:[2352,'MODE2/2352'], AUDIO:[2352,'AUDIO'], MODE1:[2048,'MODE1/2048'], MODE2_FORM1:[2048,'MODE1/2048'], MODE2:[2336,'MODE2/2336'], MODE2_FORM_MIX:[2336,'MODE2/2336']};
    const fx = c.faixas.map(f => ({num:+f.TRACK, t:tipos[f.TYPE], q:+f.FRAMES, pre:+f.PREGAP || 0, v:(f.PGTYPE || '')[0] === 'V'})).sort((a, b) => a.num - b.num);
    if (fx.some(f => !f.t || f.t[0] !== fx[0].t[0])) throw new Error('mistura de setores não suportada');
    let i = 0, q = 0, ini = 0, cue = '';
    for (const f of fx) {
      f.de = ini; f.ate = ini + f.q; ini += Math.ceil(f.q / 4) * 4;
      cue += '  TRACK ' + Roms.dois(f.num) + ' ' + f.t[1] + '\r\n';
      if (f.pre && f.v) cue += '    INDEX 00 ' + Roms.msf(q) + '\r\n';
      else if (f.pre) cue += '    PREGAP ' + Roms.msf(f.pre) + '\r\n';
      cue += '    INDEX 01 ' + Roms.msf(q + (f.v ? f.pre : 0)) + '\r\n';
      q += f.q;
    }
    let quadro = 0;
    await cada(c, d => {
      for (let p = 0; p < d.length; p += 2448, quadro++) {
        while (i < fx.length && quadro >= fx[i].ate) i++;
        const f = fx[i];
        if (!f || quadro < f.de) continue;
        const s = d.slice(p, p + f.t[0]);
        if (f.t[1] === 'AUDIO') trocar(s);
        o.add(s);
      }
    });
    return {bin:o.blob(), dados:fx.length === 1 && fx[0].t[1] !== 'AUDIO' ? fx[0].t[0] : 0, cue:nome => new Blob(['FILE "' + nome + '" BINARY\r\n' + cue])};
  }

  // Grava um CHD. origem: {iso} ou {faixas:[{tipo, dados, setor, pre, v}]}
  async function criar({iso, faixas, gd}){
    const dvd = !!iso, hb = dvd ? 4096 : 19584, dados = Roms.saida(), mapaCru = [], sha = sha1();
    let buf = new Uint8Array(hb), n = 0, pos = 124, total = 0;
    const comprimir = async d => new Uint8Array(await (await Roms.passar(new Blob([d]), new CompressionStream('deflate-raw'))).arrayBuffer());
    const fechar = async () => {
      const logico = dvd ? buf.subarray(0, n) : buf.subarray(0, n);
      sha.add(logico); total += logico.length;
      let c;
      if (dvd) c = await comprimir(buf);
      else {
        const base = new Uint8Array(8 * 2352);
        for (let i = 0; i < 8; i++) base.set(buf.subarray(i*2448, i*2448+2352), i*2352);
        const a = await comprimir(base), b = await comprimir(new Uint8Array(768));
        c = new Uint8Array(3 + a.length + b.length); poe(c, 1, 2, a.length); c.set(a, 3); c.set(b, 3 + a.length);
      }
      const bruto = c.length >= hb, x = bruto ? buf.slice() : c;
      mapaCru.push({tipo:bruto ? 4 : 0, tam:x.length, pos, crc:crc16(buf)});
      dados.add(x); pos += x.length; buf = new Uint8Array(hb); n = 0;
    };
    const por = async (d, passo) => { buf.set(d, n); n += passo; if (n === hb) await fechar(); };
    const meta = [];
    if (dvd) {
      if (iso.size % 2048) throw new Error('ISO com tamanho inválido');
      for (let p = 0; p < iso.size; p += 4096) { const d = await ler(iso, p, p + 4096); await por(d, d.length); }
      meta.push(['DVD ', '']);
    } else {
      for (const [i, f] of faixas.entries()) {
        const q = f.dados.size / f.setor;
        if (!Number.isInteger(q)) throw new Error('o tamanho do .bin não bate com o .cue');
        for (let p = 0; p < q; p += 256) {
          const d = await ler(f.dados, p * f.setor, (p + 256) * f.setor);
          for (let j = 0; j < d.length; j += f.setor) {
            const s = d.slice(j, j + f.setor);
            if (f.tipo === 'AUDIO') trocar(s);
            await por(s, 2448);
          }
        }
        const pad = f.pad || 0;
        for (let k = 0; k < pad; k++) await por(new Uint8Array(0), 2448);
        for (let k = q + pad; k % 4; k++) await por(new Uint8Array(0), 2448);
        meta.push([gd ? 'CHGD' : 'CHT2', 'TRACK:' + (i+1) + ' TYPE:' + f.tipo + ' SUBTYPE:NONE FRAMES:' + (q + pad) + (gd ? ' PAD:' + pad : '') + ' PREGAP:' + f.pre + ' PGTYPE:' + (f.v ? 'V' + f.tipo : 'MODE1') + ' PGSUB:NONE POSTGAP:0']);
      }
    }
    if (n) await fechar();
    const rawsha = sha.fim(), blocos = [], resumos = [];
    let mp = pos;
    meta.forEach(([tag, t], i) => {
      const d = txt(t + '\0'), m = new Uint8Array(16 + d.length);
      m.set(txt(tag)); m[4] = 1; poe(m, 5, 3, d.length); mp += m.length;
      poe(m, 8, 8, i < meta.length - 1 ? mp : 0); m.set(d, 16); blocos.push(m);
      resumos.push([...txt(tag), ...sha1().add(d).fim()]);
    });
    resumos.sort((a, b) => { const i = a.findIndex((v, k) => v !== b[k]); return i < 0 ? 0 : a[i] - b[i]; });
    const geral = sha1().add(rawsha); resumos.forEach(r => geral.add(r));
    // mapa: árvore com os 16 símbolos de 4 bits
    const fluxo = [];
    let ac = 0, nb = 0;
    const bit = (v, k) => { for (let i = k - 1; i >= 0; i--) { ac = ac * 2 + (Math.floor(v / 2 ** i) % 2); if (++nb === 8) { fluxo.push(ac); ac = nb = 0; } } };
    for (let i = 0; i < 16; i++) bit(4, 4);
    mapaCru.forEach(e => bit(e.tipo, 4));
    mapaCru.forEach(e => { if (e.tipo === 0) bit(e.tam, 24); bit(e.crc, 16); });
    if (nb) bit(0, 8 - nb);
    const cru = new Uint8Array(mapaCru.length * 12);
    mapaCru.forEach((e, i) => { cru[i*12] = e.tipo; poe(cru, i*12+1, 3, e.tam); poe(cru, i*12+4, 6, e.pos); poe(cru, i*12+10, 2, e.crc); });
    const mh = new Uint8Array(16); poe(mh, 0, 4, fluxo.length); poe(mh, 4, 6, 124); poe(mh, 10, 2, crc16(cru)); mh[12] = 24;
    const h = new Uint8Array(124);
    h.set(txt('MComprHD')); poe(h, 8, 4, 124); poe(h, 12, 4, 5); h.set(txt(dvd ? 'zlib' : 'cdzl'), 16);
    poe(h, 32, 8, total); poe(h, 40, 8, mp); poe(h, 48, 8, pos); poe(h, 56, 4, hb); poe(h, 60, 4, dvd ? 2048 : 2448);
    h.set(rawsha, 64); h.set(geral.fim(), 84);
    return new Blob([h, dados.blob(), ...blocos, mh, new Uint8Array(fluxo)]);
  }

  return {abrir, extrair, criar, lzma, flac};
})();
