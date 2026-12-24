// Camada de serviço: imagens de disco (ROMs). Tudo é lido em blocos para poupar memória
const Roms = (() => {
  const SYNC = [0,...Array(10).fill(255),0];
  const F = new Uint8Array(256), B = new Uint8Array(256), EDC = new Uint32Array(256), CRC = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const j = ((i << 1) ^ (i & 128 ? 0x11D : 0)) & 255; F[i] = j; B[i ^ j] = i;
    let e = i, c = i;
    for (let k = 0; k < 8; k++) { e = (e >>> 1) ^ (e & 1 ? 0xD8018001 : 0); c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); }
    EDC[i] = e; CRC[i] = c;
  }
  const soma = (t, d, v) => { for (let i = 0; i < d.length; i++) v = t[(v ^ d[i]) & 255] ^ (v >>> 8); return v >>> 0; };
  const ler = async (blob, ini = 0, fim = blob.size) => new Uint8Array(await blob.slice(ini, fim).arrayBuffer());
  const u32 = (b, p) => (b[p] | b[p+1] << 8 | b[p+2] << 16 | b[p+3] << 24) >>> 0;
  const poe32 = (b, p, v) => new DataView(b.buffer, b.byteOffset).setUint32(p, v, true);
  const ascii = (b, p, n) => String.fromCharCode(...b.subarray(p, p + n));
  const dois = n => String(n).padStart(2, '0');
  const msf = s => dois(s / 4500 | 0) + ':' + dois((s / 75 | 0) % 60) + ':' + dois(s % 75);
  const bcd = n => (n / 10 | 0) << 4 | n % 10;
  const ext = n => n.split('.').pop().toLowerCase();

  // EDC/ECC de um setor de 2352 bytes
  function ecc(s, maj, min, mult, inc, dest){
    const tam = maj * min;
    for (let i = 0; i < maj; i++) {
      let p = (i >> 1) * mult + (i & 1), a = 0, b = 0;
      for (let k = 0; k < min; k++) {
        const v = s[12 + p]; p += inc; if (p >= tam) p -= tam;
        a = F[a ^ v]; b ^= v;
      }
      a = B[F[a] ^ b]; s[dest + i] = a; s[dest + i + maj] = a ^ b;
    }
  }
  function selar(s, tipo){
    if (tipo === 1) { poe32(s, 2064, soma(EDC, s.subarray(0, 2064), 0)); s.fill(0, 2068, 2076); }
    else if (tipo === 2) poe32(s, 2072, soma(EDC, s.subarray(16, 2072), 0));
    else { poe32(s, 2348, soma(EDC, s.subarray(16, 2348), 0)); return; }
    const end = s.slice(12, 16);
    if (tipo === 2) s.fill(0, 12, 16);
    ecc(s, 86, 24, 2, 86, 2076); ecc(s, 52, 43, 86, 88, 2248);
    s.set(end, 12);
  }

  // Junta pedaços em Blobs para o navegador poder usar o disco
  function saida(){
    const partes = []; let fila = [], n = 0;
    const fechar = () => { if (fila.length) partes.push(new Blob(fila)); fila = []; n = 0; };
    return { add(d){ fila.push(d); n += d.length; if (n > 8e6) fechar(); }, blob(){ fechar(); return new Blob(partes); } };
  }

  async function passar(blob, tipo){
    return new Response(blob.stream().pipeThrough(tipo)).blob();
  }

  // ISO (2048) -> BIN (MODE2/2352)
  async function isoParaBin(iso){
    if (iso.size % 2048) throw new Error('ISO com tamanho inválido');
    const o = saida();
    for (let p = 0, lba = 150; p < iso.size; p += 2048 * 512) {
      const d = await ler(iso, p, p + 2048 * 512);
      for (let i = 0; i < d.length; i += 2048, lba++) {
        const s = new Uint8Array(2352);
        s.set(SYNC); s.set([bcd(lba / 4500 | 0), bcd((lba / 75 | 0) % 60), bcd(lba % 75), 2], 12);
        s[18] = s[22] = 8;
        s.set(d.subarray(i, i + 2048), 24); selar(s, 2); o.add(s);
      }
    }
    return o.blob();
  }

  // Faixa única bruta -> ISO
  async function binParaIso(bin, tam){
    const o = saida();
    for (let p = 0; p < bin.size; p += tam * 512) {
      const d = await ler(bin, p, p + tam * 512);
      for (let i = 0; i + 2352 <= d.length; i += tam) {
        const modo = d[i+15];
        if (modo === 2 && d[i+18] & 32) throw new Error('o disco usa setores de áudio/vídeo (XA) que não cabem em ISO; mantenha em BIN + CUE');
        const ini = i + (modo === 1 ? 16 : 24);
        o.add(d.slice(ini, ini + 2048));
      }
    }
    return o.blob();
  }

  async function descompactarCso(arq){
    const h = await ler(arq, 0, 24);
    if (ascii(h, 0, 4) !== 'CISO' || h[20] > 1) throw new Error('CSO inválido ou versão não suportada');
    const total = u32(h, 8) + u32(h, 12) * 2**32, bloco = u32(h, 16), desl = h[21];
    const n = Math.ceil(total / bloco), idx = await ler(arq, 24, 24 + (n + 1) * 4), o = saida();
    for (let i = 0; i < n; i++) {
      const a = u32(idx, i*4), b = u32(idx, i*4+4), tam = Math.min(bloco, total - i * bloco);
      const ini = (a & 0x7fffffff) * 2**desl;
      if (a >>> 31) o.add(await ler(arq, ini, ini + tam));
      else o.add(await inflar(arq.slice(ini, (b & 0x7fffffff) * 2**desl), tam));
    }
    return o.blob();
  }

  // Ignora bytes de preenchimento depois do fim do bloco deflate
  async function inflar(blob, tam){
    const leitor = blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const r = new Uint8Array(tam); let n = 0;
    try {
      while (n < tam) { const {value, done} = await leitor.read(); if (done) break; r.set(value.subarray(0, tam - n), n); n += value.length; }
    } catch (e) { if (n < tam) throw new Error('bloco compactado corrompido'); }
    if (n < tam) throw new Error('arquivo incompleto');
    return r;
  }

  async function compactarCso(iso){
    const n = Math.ceil(iso.size / 2048), h = new Uint8Array(24), idx = new Uint8Array((n + 1) * 4), o = saida();
    h.set([67,73,83,79]); poe32(h, 4, 24); poe32(h, 8, iso.size % 2**32); poe32(h, 12, iso.size / 2**32); poe32(h, 16, 2048); h[20] = 1;
    let pos = 24 + idx.length;
    if (iso.size > 1.9e9) h[21] = 2; // alinha em 4 bytes para discos grandes
    const al = 2 ** h[21];
    const alinhar = () => { const r = (al - pos % al) % al; if (r) { o.add(new Uint8Array(r)); pos += r; } };
    for (let i = 0; i < n; i++) {
      alinhar();
      const d = await ler(iso, i * 2048, (i + 1) * 2048);
      const c = new Uint8Array(await (await passar(new Blob([d]), new CompressionStream('deflate-raw'))).arrayBuffer());
      const bruto = c.length >= d.length;
      poe32(idx, i*4, (pos / al | (bruto ? 0x80000000 : 0)) >>> 0);
      o.add(bruto ? d : c); pos += bruto ? d.length : c.length;
    }
    alinhar(); poe32(idx, n*4, pos / al);
    return new Blob([h, idx, o.blob()]);
  }

  // Monta o texto de um .cue para um único .bin
  const cue = (nome, faixas) => 'FILE "' + nome + '" BINARY\r\n' + faixas.map(f =>
    '  TRACK ' + dois(f.num) + ' ' + (f.audio ? 'AUDIO' : 'MODE' + (f.modo || 2) + '/2352') + '\r\n' +
    (f.audio && f.pre != null && f.pre < f.inicio ? '    INDEX 00 ' + msf(f.pre) + '\r\n' : '') +
    '    INDEX 01 ' + msf(f.inicio) + '\r\n').join('');

  // Remove subcanais (setores de 2448 bytes)
  async function limpar(blob, tam){
    if (tam === 2352 || tam === 2048) return blob;
    const o = saida();
    for (let p = 0; p < blob.size; p += tam * 512) {
      const d = await ler(blob, p, p + tam * 512);
      for (let i = 0; i + 2352 <= d.length; i += tam) o.add(d.slice(i, i + 2352));
    }
    return o.blob();
  }

  // Descobre o tipo de setor: 2352/2448 (bruto) ou 2048
  async function setor(blob){
    const b = await ler(blob, 0, 4912);
    const sync = p => SYNC.every((v, i) => b[p+i] === v);
    if (!sync(0)) return {tam:2048};
    return {tam:sync(2448) ? 2448 : 2352, modo:b[15]};
  }

  // Agrupa os arquivos anexados em jogos
  async function agrupar(arquivos){
    const mapa = new Map(arquivos.map(f => [f.name.toLowerCase(), f])), usados = new Set(), jogos = [];
    const achar = n => mapa.get(n.split(/[\\/]/).pop().toLowerCase());
    const ordem = f => ({m3u:0, cue:1, gdi:1}[ext(f.name)] ?? 2);
    for (const f of [...arquivos].sort((a, b) => ordem(a) - ordem(b))) {
      if (usados.has(f)) continue;
      const tipo = ext(f.name), base = f.name.replace(/(\.iso)?\.[^.]+$/i, '');
      const jogo = {tipo, nome:f.name, base, arquivo:f, extras:[], falta:[]};
      const juntar = n => { const x = achar(n); if (!x) jogo.falta.push(n); else if (!jogo.extras.includes(x)) { jogo.extras.push(x); usados.add(x); } return x; };
      const doCue = async c => { for (const m of (await c.text()).matchAll(/^\s*FILE\s+(?:"([^"]+)"|(\S+))/gim)) juntar(m[1] || m[2]); };
      if (tipo === 'cue') await doCue(f);
      if (tipo === 'gdi') for (const m of (await f.text()).matchAll(/^[ \t]*\d+[ \t]+\d+[ \t]+\d+[ \t]+\d+[ \t]+(?:"([^"]+)"|(\S+))/gm)) juntar(m[1] || m[2]);
      if (tipo === 'm3u') for (const n of (await f.text()).split(/\r?\n/).map(l => l.trim()).filter(l => l && l[0] !== '#')) {
        const x = juntar(n);
        if (x && ext(n) === 'cue') await doCue(x);
        if (x && ext(n) === 'gdi') for (const m of (await x.text()).matchAll(/^[ \t]*\d+[ \t]+\d+[ \t]+\d+[ \t]+\d+[ \t]+(?:"([^"]+)"|(\S+))/gm)) juntar(m[1] || m[2]);
      }
      usados.add(f); jogos.push(jogo);
    }
    return jogos;
  }

  // Lê o .cue e devolve as faixas com os dados de cada uma
  async function faixasCue(j){
    const faixas = []; let arq;
    const q = t => t.split(':').reduce((a, v, i) => a + v * [4500,75,1][i], 0);
    for (const l of (await j.arquivo.text()).split(/\r?\n/)) {
      let m;
      if ((m = l.match(/^\s*FILE\s+(?:"([^"]+)"|(\S+))/i))) arq = j.extras.find(f => f.name.toLowerCase() === (m[1] || m[2]).split(/[\\/]/).pop().toLowerCase());
      else if ((m = l.match(/^\s*TRACK\s+\d+\s+(\S+)/i))) {
        const t = {'MODE1/2352':['MODE1_RAW',2352], 'MODE2/2352':['MODE2_RAW',2352], 'AUDIO':['AUDIO',2352], 'MODE1/2048':['MODE1',2048], 'MODE2/2336':['MODE2',2336]}[m[1].toUpperCase()];
        if (!t) throw new Error('tipo de faixa não suportado: ' + m[1]);
        faixas.push({arq, tipo:t[0], setor:t[1], pre:0, v:false});
      }
      else if ((m = l.match(/^\s*INDEX\s+0?([01])\s+([\d:]+)/i))) faixas.at(-1)[m[1] === '0' ? 'i0' : 'i1'] = q(m[2]);
      else if ((m = l.match(/^\s*PREGAP\s+([\d:]+)/i))) faixas.at(-1).pre = q(m[1]);
    }
    if (!faixas.length) throw new Error('.cue sem faixas');
    faixas.forEach((f, i) => {
      if (f.i0 != null) { f.pre = f.i1 - f.i0; f.v = true; }
      const prox = faixas[i+1], mesmo = prox && prox.arq === f.arq;
      f.dados = f.arq.slice((f.i0 ?? f.i1) * f.setor, mesmo ? (prox.i0 ?? prox.i1) * f.setor : f.arq.size);
    });
    return faixas;
  }

  async function opcoes(j, con){
    if (!con.entradas.includes(j.tipo)) return {aviso:'Arquivos .' + j.tipo + ' não são usados nesta página (' + con.nome + ').'};
    if (con.extra) return Outros.opcoes(j, con);
    if (con.cart) return Cartuchos.opcoes(j, con);
    if (con.id === 'n64') {
      if (j.tipo === 'ndd') return {aviso:'Discos de 64DD (.ndd) não têm conversão: abra direto no emulador.'};
      const de = await N64.formato(j.arquivo);
      const nomes = {z64:'Z64 (big-endian)', n64:'N64 (little-endian)', v64:'V64 (byte-swapped)'};
      return {lista:Object.fromEntries(Object.entries(nomes).filter(([k]) => k !== de))};
    }
    const r = await formatos(j);
    if (!r.lista) return r;
    let ok = Object.entries(r.lista).filter(([k]) => con.saidas.includes(k));
    const paraIso = k => ['iso','cso','gz'].includes(k);
    if (ok.some(([k]) => paraIso(k)) && !(await cabeEmIso(j))) ok = ok.filter(([k]) => !paraIso(k));
    if (!ok.length) return {aviso:'Não há conversão deste arquivo para ' + con.nome + '.'};
    return {lista:Object.fromEntries(ok.map(([k, t]) => [k, {chd:'CHD', bincue:'BIN + CUE em ZIP', iso:'ISO', cso:'CSO', gz:'ISO.GZ', zip:t}[k]]))};
  }

  // Lê o disco inteiro antes de oferecer ISO, CSO ou ISO.GZ
  async function cabeEmIso(j){
    let bin, tam = 2352;
    if (j.tipo === 'chd') {
      const c = await Chd.abrir(j.arquivo);
      if (c.gd) return {aviso:'CHD de GD-ROM: use a página do Dreamcast.'};
      if (c.dvd) return true;
      const r = await Chd.extrair(c);
      bin = r.bin; tam = r.dados;
    } else if (j.tipo === 'cue') {
      const [f] = await faixasCue(j);
      bin = f.dados; tam = f.setor;
    } else {
      const disco = j.tipo === 'cso' ? await descompactarCso(j.arquivo)
        : j.tipo === 'gz' ? await passar(j.arquivo, new DecompressionStream('gzip')) : j.arquivo;
      const s = await setor(disco);
      if (s.tam === 2048) return disco.size % 2048 === 0;
      bin = await limpar(disco, s.tam);
    }
    if (tam === 2048) return true;
    if (tam !== 2352) return false;
    for (let p = 0; p < bin.size; p += 2352 * 512) {
      const d = await ler(bin, p, p + 2352 * 512);
      for (let i = 0; i + 2352 <= d.length; i += 2352) if (d[i+15] === 2 && d[i+18] & 32) return false;
    }
    return true;
  }

  async function formatos(j){
    if (j.tipo === 'bin') return {aviso:'O .bin só é convertido junto com o .cue. Anexe também o .cue.'};
    if (j.falta.length) return {aviso:'Anexe também: ' + j.falta.join(', ')};
    const t = {chd:'CHD (DuckStation, PCSX2, NetherSX2, PPSSPP)', bincue:'BIN + CUE em ZIP (PS1: DuckStation, ARMSX1)', iso:'ISO (PS2 / PSP)', cso:'CSO (PSP e PS2)', gz:'ISO.GZ (PS2: PCSX2, NetherSX2, ARMSX2)'};
    const so = (...k) => ({lista:Object.fromEntries(k.map(x => [x, t[x]]))});
    if (j.tipo === 'm3u') return {lista:{zip:'M3U + discos em um ZIP'}};
    if (j.tipo === 'cue') {
      const f = await faixasCue(j);
      return f.length === 1 && f[0].tipo !== 'AUDIO' ? so('chd','iso','cso','gz') : so('chd');
    }
    if (j.tipo === 'chd') {
      const c = await Chd.abrir(j.arquivo);
      if (c.dvd) return so('iso','cso','gz');
      return c.faixas.length === 1 && c.faixas[0].TYPE !== 'AUDIO' ? so('bincue','iso','cso','gz') : so('bincue');
    }
    if (j.tipo === 'img' && (await setor(j.arquivo)).tam !== 2048) return so('chd','bincue','iso','cso','gz');
    if (['iso','img','cso','gz'].includes(j.tipo)) return so(...['chd','bincue','iso','cso','gz'].filter(k => k !== j.tipo));
    return {aviso:'Formato não reconhecido.'};
  }

  // Devolve {nome, blob}[]
  async function converter(j, para, base, con){
    const um = (e, blob) => [{nome:base + '.' + e, blob}];
    const par = (bin, c) => [{nome:base + '.bin', blob:bin}, {nome:base + '.cue', blob:c}];
    const simples = modo => new Blob([cue(base + '.bin', [{num:1, inicio:0, modo}])]);
    if (para === 'zip') return [j.arquivo, ...j.extras].map(f => ({nome:f.name, blob:f}));
    let bin, iso, modo = 2;
    if (con.extra) return Outros.converter(j, para, base, con);
    if (con.cart) return um(para, await Cartuchos.converter(j, para, con));
    if (con.id === 'n64') return um(para, await N64.converter(j.arquivo, para));
    if (j.tipo === 'chd') {
      const r = await Chd.extrair(await Chd.abrir(j.arquivo));
      if (r.iso) iso = r.iso;
      else if (para === 'bincue') return par(r.bin, r.cue(base + '.bin'));
      else if (r.dados === 2048) iso = r.bin;
      else bin = r.bin;
    } else if (j.tipo === 'cue') {
      const f = await faixasCue(j);
      if (para === 'chd') return um('chd', await Chd.criar({faixas:f}));
      if (f[0].setor === 2048) iso = f[0].dados; else bin = f[0].dados;
    } else {
      if (j.tipo === 'cso') iso = await descompactarCso(j.arquivo);
      else if (j.tipo === 'gz') iso = await passar(j.arquivo, new DecompressionStream('gzip'));
      else iso = j.arquivo;
      const s = await setor(iso);
      if (s.tam !== 2048) { bin = await limpar(iso, s.tam); iso = null; modo = s.modo; }
    }
    // Em consoles de CD, um ISO precisa virar disco de CD, não de DVD
    if (iso && con.modo === 1 && j.tipo !== 'chd') {
      if (para === 'chd') return um('chd', await Chd.criar({faixas:[{tipo:'MODE1', setor:2048, pre:0, dados:iso}]}));
      if (para === 'bincue') return par(iso, new Blob(['FILE "' + base + '.bin" BINARY\r\n  TRACK 01 MODE1/2048\r\n    INDEX 01 00:00:00\r\n']));
    }
    if (iso && con.modo === 2 && para === 'chd' && j.tipo !== 'chd') { bin = await isoParaBin(iso); iso = null; }
    if (para === 'chd') return um('chd', await Chd.criar(iso ? {iso} : {faixas:[{tipo:'MODE' + modo + '_RAW', setor:2352, pre:0, dados:bin}]}));
    if (para === 'bincue') return iso ? par(await isoParaBin(iso), simples(2)) : par(bin, simples(modo));
    if (!iso) iso = await binParaIso(bin, 2352);
    if (para === 'cso') return um('cso', await compactarCso(iso));
    if (para === 'gz') return um('iso.gz', await passar(iso, new CompressionStream('gzip')));
    return um('iso', iso);
  }

  // ZIP sem compressão
  async function zip(itens){
    const partes = [], central = []; let pos = 0;
    for (const {nome, blob} of itens) {
      let crc = 0xffffffff;
      for (let p = 0; p < blob.size; p += 4e6) crc = soma(CRC, await ler(blob, p, p + 4e6), crc);
      crc = (crc ^ 0xffffffff) >>> 0;
      const n = new TextEncoder().encode(nome);
      if (pos + blob.size > 0xffff0000) throw new Error('o ZIP passaria de 4 GB, o limite desta página');
      const l = new Uint8Array(30), c = new Uint8Array(46);
      l.set([80,75,3,4,20,0,0,8]); l[12] = 33; poe32(l, 14, crc); poe32(l, 18, blob.size); poe32(l, 22, blob.size); l[26] = n.length; l[27] = n.length >> 8;
      c.set([80,75,1,2,20,0,20,0,0,8]); c[14] = 33; poe32(c, 16, crc); poe32(c, 20, blob.size); poe32(c, 24, blob.size); c[28] = n.length; c[29] = n.length >> 8; poe32(c, 42, pos);
      partes.push(l, n, blob); central.push(c, n); pos += 30 + n.length + blob.size;
    }
    const f = new Uint8Array(22);
    f.set([80,75,5,6]); f[8] = f[10] = itens.length; poe32(f, 12, new Blob(central).size); poe32(f, 16, pos);
    return new Blob([...partes, ...central, f], {type:'application/zip'});
  }

  // Recria sync e ECC de um setor guardado sem eles no CHD
  function eccSetor(s){
    s.set(SYNC);
    const end = s.slice(12, 16);
    if (s[15] === 2) s.fill(0, 12, 16);
    ecc(s, 86, 24, 2, 86, 2076); ecc(s, 52, 43, 86, 88, 2248);
    s.set(end, 12);
  }

  return {agrupar, opcoes, converter, zip, saida, passar, inflar, eccSetor, msf, dois};
})();
