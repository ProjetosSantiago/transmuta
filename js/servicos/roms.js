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

  async function ecmParaBin(arq){
    let buf = new Uint8Array(0), base = 0, p = 0, edc = 0;
    const pegar = async n => {
      if (p + n > base + buf.length) { base = p; buf = await ler(arq, p, p + Math.max(n, 4e6)); }
      const r = buf.subarray(p - base, p - base + n);
      if (r.length < n) throw new Error('ECM incompleto');
      p += n; return r;
    };
    if (ascii(await pegar(4), 0, 4) !== 'ECM\0') throw new Error('ECM inválido');
    const o = saida(), emitir = d => { edc = soma(EDC, d, edc); o.add(d); };
    for (;;) {
      let c = (await pegar(1))[0], n = (c >> 2) & 31, m = 32;
      const tipo = c & 3;
      while (c & 128) { c = (await pegar(1))[0]; n += (c & 127) * m; m *= 128; }
      if (n === 0xffffffff) break;
      n++;
      if (!tipo) { while (n) { const k = Math.min(n, 65536); emitir((await pegar(k)).slice()); n -= k; } continue; }
      while (n--) {
        const s = new Uint8Array(2352); s.set(SYNC);
        if (tipo === 1) { s[15] = 1; s.set(await pegar(3), 12); s.set(await pegar(2048), 16); }
        else { s[15] = 2; s.set(await pegar(tipo === 2 ? 2052 : 2328), 20); s.copyWithin(16, 20, 24); }
        selar(s, tipo);
        emitir(tipo === 1 ? s : s.slice(16));
      }
    }
    if (u32(await pegar(4), 0) !== edc) throw new Error('ECM corrompido (verificação falhou)');
    return o.blob();
  }

  // EBOOT.PBP de PS1 -> lista de discos {bin, faixas}
  async function pbp(arq){
    const h = await ler(arq, 0, 40);
    if (ascii(h, 1, 3) !== 'PBP') throw new Error('PBP inválido');
    const psar = u32(h, 36), id = ascii(await ler(arq, psar, psar + 12), 0, 12);
    let discos = [psar];
    if (id === 'PSTITLEIMG00') {
      const t = await ler(arq, psar + 0x200, psar + 0x214);
      discos = [0,1,2,3,4].map(i => u32(t, i*4)).filter(x => x).map(x => psar + x);
    } else if (id !== 'PSISOIMG0000') throw new Error('este PBP não é um jogo de PS1 (homebrew e jogos de PSP já rodam como PBP no PPSSPP)');
    const res = [];
    for (const d of discos) {
      if (ascii(await ler(arq, d, d + 8), 0, 8) !== 'PSISOIMG') throw new Error('PBP criptografado (PSN oficial) não é suportado');
      const toc = await ler(arq, d + 0x800, d + 0xC00), idx = await ler(arq, d + 0x4000, d + 0x100000);
      const de = v => (v >> 4) * 10 + (v & 15), tempo = p => de(toc[p]) * 4500 + de(toc[p+1]) * 75 + de(toc[p+2]);
      const faixas = []; let total = 0;
      for (let p = 0; p + 10 <= toc.length && toc[p]; p += 10) {
        if (toc[p+2] === 0xA2) total = tempo(p+7) - 150;
        else if (toc[p+2] < 0xA0) faixas.push({num:de(toc[p+2]), audio:!(toc[p] & 0x40), inicio:tempo(p+7) - 150});
      }
      const o = saida(); let escrito = 0;
      for (let p = 0; p < idx.length; p += 32) {
        const off = u32(idx, p), tam = idx[p+4] | idx[p+5] << 8;
        if (!tam) break;
        const parte = arq.slice(d + 0x100000 + off, d + 0x100000 + off + tam);
        const bloco = tam === 0x9300 ? await ler(parte) : await inflar(parte, 0x9300);
        const util = total ? bloco.subarray(0, Math.max(0, total * 2352 - escrito)) : bloco;
        o.add(util); escrito += util.length;
      }
      res.push({bin:o.blob(), faixas});
    }
    return res;
  }

  // Monta o texto de um .cue para um único .bin
  const cue = (nome, faixas) => 'FILE "' + nome + '" BINARY\r\n' + faixas.map(f =>
    '  TRACK ' + dois(f.num) + ' ' + (f.audio ? 'AUDIO' : 'MODE' + (f.modo || 2) + '/2352') + '\r\n' +
    (f.audio && f.pre != null && f.pre < f.inicio ? '    INDEX 00 ' + msf(f.pre) + '\r\n' : '') +
    '    INDEX 01 ' + msf(f.inicio) + '\r\n').join('');

  function faixasCcd(t){
    return t.split(/\[/).filter(s => s.startsWith('Entry')).map(s => {
      const v = k => Number((s.match(new RegExp(k + '=(\\S+)')) || [])[1]);
      return {num:v('Point'), audio:!(v('Control') & 4), inicio:v('PLBA')};
    }).filter(f => f.num > 0 && f.num < 100).sort((a, b) => a.num - b.num);
  }

  async function faixasMds(mds){
    const b = await ler(mds);
    if (ascii(b, 0, 16) !== 'MEDIA DESCRIPTOR') throw new Error('MDS inválido');
    const ses = u32(b, 0x50), blocos = b[ses + 10], ini = u32(b, ses + 20), faixas = [];
    for (let i = 0; i < blocos; i++) {
      const p = ini + i * 80;
      if (b[p+4] > 0 && b[p+4] < 100) faixas.push({num:b[p+4], audio:(b[p] & 7) === 1, modo:(b[p] & 7) === 2 ? 1 : 2,
        tam:b[p+16] | b[p+17] << 8, pos:u32(b, p+40) + u32(b, p+44) * 2**32, lba:u32(b, p+36)});
    }
    if (!faixas.length) throw new Error('nenhuma faixa no MDS');
    return faixas;
  }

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
    const ordem = f => ({m3u:0, cue:1, ccd:1, mds:1}[ext(f.name)] ?? 2);
    for (const f of [...arquivos].sort((a, b) => ordem(a) - ordem(b))) {
      if (usados.has(f)) continue;
      const tipo = ext(f.name), base = f.name.replace(/(\.iso)?\.[^.]+$/i, '');
      const jogo = {tipo, nome:f.name, base, arquivo:f, extras:[], falta:[]};
      const juntar = n => { const x = achar(n); if (x) { jogo.extras.push(x); usados.add(x); } else jogo.falta.push(n); return x; };
      if (tipo === 'cue') [...(await f.text()).matchAll(/^\s*FILE\s+(?:"([^"]+)"|(\S+))/gim)].forEach(m => juntar(m[1] || m[2]));
      if (tipo === 'ccd') { juntar(base + '.img'); if (achar(base + '.sub')) juntar(base + '.sub'); }
      if (tipo === 'mds') juntar(base + '.mdf');
      if (tipo === 'm3u') {
        for (const n of (await f.text()).split(/\r?\n/).map(l => l.trim()).filter(l => l && l[0] !== '#')) {
          const x = juntar(n);
          if (x && ext(n) === 'cue') for (const m of (await x.text()).matchAll(/^\s*FILE\s+"([^"]+)"/gim)) juntar(m[1]);
        }
      }
      usados.add(f); jogos.push(jogo);
    }
    return jogos;
  }

  const AVISOS = {
    chd:'CHD não pode ser convertido no navegador. Use o chdman (vem com o MAME): “chdman extractcd -i jogo.chd -o jogo.cue” ou, para criar, “chdman createcd -i jogo.cue -o jogo.chd”. DuckStation, PCSX2, NetherSX2 e PPSSPP já abrem CHD.',
    elf:'ELF é um programa executável, não um disco. Abra direto no emulador.',
    prx:'PRX é um módulo do PSP, não um disco. Não há conversão possível.',
    sub:'Anexe também o .ccd e o .img deste jogo.'
  };

  async function opcoes(j){
    if (AVISOS[j.tipo]) return {aviso:AVISOS[j.tipo]};
    if (j.tipo === 'bin') return {aviso:'O .bin só é convertido junto com o .cue. Anexe também o .cue.'};
    if (j.tipo === 'mdf') return {aviso:'Anexe também o .mds deste jogo.'};
    if (j.falta.length) return {aviso:'Anexe também: ' + j.falta.join(', ')};
    const disco = {bincue:'BIN + CUE em ZIP (PS1: DuckStation, ARMSX1)', iso:'ISO (PS2 / PSP)', cso:'CSO (PSP e PS2)', gz:'ISO.GZ (PS2: PCSX2, NetherSX2, ARMSX2)'};
    if (j.tipo === 'm3u') return {lista:{zip:'M3U + discos em um ZIP'}};
    if (j.tipo === 'pbp') return {lista:{bincue:disco.bincue}};
    if (j.tipo === 'ecm') return {lista:{bin:'Restaurar arquivo original (remover ECM)'}};
    if (['cue','ccd','mds'].includes(j.tipo)) {
      const l = {...disco};
      if (j.tipo === 'cue') delete l.bincue;
      return {lista:l};
    }
    if (j.tipo === 'img' && (await setor(j.arquivo)).tam !== 2048) return {lista:{bincue:disco.bincue, iso:disco.iso, cso:disco.cso, gz:disco.gz}};
    if (['iso','img','cso','gz'].includes(j.tipo)) {
      const l = {...disco}; delete l[j.tipo === 'img' ? 'iso' : j.tipo];
      if (j.tipo === 'img') l.iso = disco.iso;
      return {lista:l};
    }
    return {aviso:'Formato não reconhecido.'};
  }

  // Devolve {nome, blob}[]
  async function converter(j, para, base){
    const um = (e, blob) => [{nome:base + '.' + e, blob}];
    const par = (nome, bin, faixas) => [{nome:nome + '.bin', blob:bin}, {nome:nome + '.cue', blob:new Blob([cue(nome + '.bin', faixas)])}];
    if (para === 'zip') return [j.arquivo, ...j.extras].map(f => ({nome:f.name, blob:f}));
    if (j.tipo === 'ecm') { const n = j.nome.replace(/\.ecm$/i, ''); return [{nome:base + '.' + (n.includes('.') ? ext(n) : 'bin'), blob:await ecmParaBin(j.arquivo)}]; }
    if (j.tipo === 'pbp') {
      const d = await pbp(j.arquivo), nomes = d.map((_, i) => base + (d.length > 1 ? ' (Disc ' + (i+1) + ')' : ''));
      const r = d.flatMap((x, i) => par(nomes[i], x.bin, x.faixas));
      if (d.length > 1) r.push({nome:base + '.m3u', blob:new Blob([nomes.map(n => n + '.cue').join('\r\n')])});
      return r;
    }
    let bin, faixas, iso, tam = 2352;
    if (j.tipo === 'cue') {
      const t = await j.arquivo.text();
      if (j.extras.length !== 1 || (t.match(/^\s*TRACK/gim) || []).length !== 1 || !/MODE[12]\/2352/i.test(t))
        throw new Error('só é possível gerar ISO, CSO ou GZ de um jogo com uma única faixa de dados');
      bin = j.extras[0];
    } else if (j.tipo === 'ccd') { bin = j.extras[0]; faixas = faixasCcd(await j.arquivo.text()); }
    else if (j.tipo === 'mds') {
      const f = await faixasMds(j.arquivo), mdf = j.extras[0], partes = [];
      let setores = 0; faixas = [];
      for (const [i, x] of f.entries()) {
        const fim = f[i+1] ? f[i+1].pos : mdf.size;
        const dados = await limpar(mdf.slice(x.pos, fim), x.tam);
        faixas.push({...x, inicio:setores}); partes.push(dados); setores += dados.size / (x.tam === 2048 ? 2048 : 2352);
      }
      if (f.every(x => x.tam === 2048)) { iso = new Blob(partes); }
      else if (f.some(x => x.tam === 2048)) throw new Error('MDS com tipos de setor misturados não é suportado');
      else bin = new Blob(partes);
    } else {
      if (j.tipo === 'cso') iso = await descompactarCso(j.arquivo);
      else if (j.tipo === 'gz') iso = await passar(j.arquivo, new DecompressionStream('gzip'));
      else iso = j.arquivo;
      const s = await setor(iso);
      if (s.tam !== 2048) { bin = await limpar(iso, s.tam); iso = null; faixas = [{num:1, inicio:0, modo:s.modo}]; }
    }
    if (para === 'bincue') return iso ? par(base, await isoParaBin(iso), [{num:1, inicio:0}]) : par(base, bin, faixas);
    if (!iso) {
      if (faixas && faixas.length !== 1) throw new Error('o disco tem várias faixas; use BIN + CUE');
      iso = await binParaIso(bin, tam);
    }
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

  return {agrupar, opcoes, converter, zip};
})();
