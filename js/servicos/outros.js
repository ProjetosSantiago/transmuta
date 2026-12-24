// Camada de serviço: Dreamcast, DS, 3DS, GameCube, Wii e Xbox
const Outros = (() => {
  const ler = async (b, i = 0, f = b.size) => new Uint8Array(await b.slice(i, f).arrayBuffer());
  const str = async (b, i, n) => String.fromCharCode(...await ler(b, i, i + n));
  const dv = u => new DataView(u.buffer, u.byteOffset, u.byteLength);
  const um = (base, e, blob) => [{nome:base + '.' + e, blob}];
  const nao = m => ({aviso:m || 'Não há conversão possível para este arquivo.'});
  const ops = (exts, atual, extra = {}) => {
    const l = {...Object.fromEntries(exts.filter(e => e !== atual).map(e => [e, e.toUpperCase()])), ...extra};
    return Object.keys(l).length ? {lista:l} : nao('Este arquivo já está pronto para o emulador.');
  };

  // ---------- Dreamcast (GD-ROM) ----------
  const linhasGdi = async f => [...(await f.text()).matchAll(/^[ \t]*(\d+)[ \t]+(\d+)[ \t]+(\d+)[ \t]+(\d+)[ \t]+(?:"([^"]+)"|(\S+))/gm)]
    .map(m => ({lba:+m[2], tipo:+m[3], setor:+m[4], nome:m[5] || m[6]}));
  async function gdiParaChd(j){
    const t = await linhasGdi(j.arquivo);
    const faixas = t.map((x, i) => {
      const dados = j.extras.find(f => f.name.toLowerCase() === x.nome.toLowerCase()), q = dados.size / x.setor;
      const pad = t[i+1] ? t[i+1].lba - x.lba - q : 0;
      if (!Number.isInteger(q) || pad < 0 || ![2048,2352].includes(x.setor)) throw new Error('o .gdi não bate com as faixas');
      return {tipo:x.tipo === 0 ? 'AUDIO' : x.setor === 2048 ? 'MODE1' : 'MODE1_RAW', setor:x.setor, pre:0, dados, pad};
    });
    return Chd.criar({faixas, gd:true});
  }
  async function chdParaGdi(j){
    const c = await Chd.abrir(j.arquivo), r = await Chd.extrair(c);
    const fx = [...c.faixas].sort((a, b) => a.TRACK - b.TRACK);
    let pos = 0, lba = 0;
    const itens = [], linhas = fx.map((f, i) => {
      const audio = f.TYPE === 'AUDIO', nome = 'track' + Roms.dois(i+1) + (audio ? '.raw' : '.bin');
      const setor = f.TYPE === 'MODE1' ? 2048 : 2352, q = +f.FRAMES - (+f.PAD || 0);
      itens.push({nome, blob:r.bin.slice(pos, pos + q * setor)});
      const l = [i+1, lba, audio ? 0 : 4, setor, nome, 0].join(' ');
      pos += +f.FRAMES * setor; lba += +f.FRAMES;
      return l;
    });
    return [{nome:j.base + '.gdi', blob:new Blob([[fx.length, ...linhas, ''].join('\n')])}, ...itens];
  }

  // ---------- GameCube e Wii ----------
  async function abrirDisco(a){
    const h = await ler(a, 0, 32), m = await str(a, 0, 4), v = dv(h);
    if (m === 'CISO') {
      const c = await ler(a, 0, 32768), sz = dv(c).getUint32(4, true), partes = [];
      let pos = 32768;
      const fim = c.subarray(8).lastIndexOf(1);
      for (let i = 0; i <= fim; i++) {
        if (c[8+i]) { partes.push(a.slice(pos, pos + sz)); pos += sz; } else partes.push(new Uint8Array(sz));
      }
      return {tipo:'ciso', disco:new Blob(partes)};
    }
    if (m === 'WBFS') {
      const sz = 2 ** h[9], n = Math.floor(143432 * 2 * 32768 / sz), t = dv(await ler(a, 2 ** h[8] + 256, 2 ** h[8] + 256 + n * 2));
      let fim = n - 1; while (fim >= 0 && !t.getUint16(fim * 2)) fim--;
      const partes = [], zero = new Blob([new Uint8Array(sz)]);
      for (let i = 0; i <= fim; i++) { const w = t.getUint16(i * 2); partes.push(w ? a.slice(w * sz, (w+1) * sz) : zero); }
      return {tipo:'wbfs', disco:new Blob(partes)};
    }
    if (v.getUint32(0, true) === 0xB10BC001) {
      const csz = Number(v.getBigUint64(8, true)), total = Number(v.getBigUint64(16, true)), sz = v.getUint32(24, true), n = v.getUint32(28, true);
      return {tipo:'gcz', async extrair(){
        const t = dv(await ler(a, 32, 32 + n * 8)), ini = 32 + n * 12, o = Roms.saida();
        const onde = i => i < n ? t.getBigUint64(i * 8, true) : BigInt(csz);
        for (let i = 0; i < n; i++) {
          const p = onde(i), de = Number(p & 0x7fffffffffffffffn), ate = Number(onde(i+1) & 0x7fffffffffffffffn);
          const bloco = a.slice(ini + de, ini + ate);
          o.add(p >> 63n ? await ler(bloco) : await ler(await Roms.passar(bloco, new DecompressionStream('deflate'))));
        }
        return o.blob().slice(0, total);
      }};
    }
    return {tipo:'iso', disco:a};
  }
  const adler = d => { let a = 1, b = 0; for (const x of d) { a = (a + x) % 65521; b = (b + a) % 65521; } return (b << 16 | a) >>> 0; };
  async function gcz(disco){
    const sz = 16384, n = Math.ceil(disco.size / sz), cab = new Uint8Array(32 + n * 12), v = dv(cab), o = Roms.saida();
    let pos = 0;
    for (let i = 0; i < n; i++) {
      const d = new Uint8Array(sz); d.set(await ler(disco, i * sz, (i+1) * sz));
      const c = await ler(await Roms.passar(new Blob([d]), new CompressionStream('deflate')));
      const bruto = c.length >= sz, x = bruto ? d : c;
      v.setBigUint64(32 + i * 8, BigInt(pos) | (bruto ? 1n << 63n : 0n), true); v.setUint32(32 + n * 8 + i * 4, adler(x), true);
      o.add(x); pos += x.length;
    }
    v.setUint32(0, 0xB10BC001, true); v.setUint32(4, 1, true); v.setBigUint64(8, BigInt(pos), true);
    v.setBigUint64(16, BigInt(disco.size), true); v.setUint32(24, sz, true); v.setUint32(28, n, true);
    return new Blob([cab, o.blob()]);
  }
  // Divide em blocos de 2 MB e informa quais têm dados
  async function usados(disco){
    const sz = 2097152, r = [];
    for (let p = 0; p < disco.size; p += sz) r.push(p === 0 || (await ler(disco, p, p + sz)).some(x => x));
    return {sz, r};
  }
  const bloco = (disco, i, sz) => { const b = disco.slice(i * sz, (i+1) * sz); return new Blob([b, new Uint8Array(sz - b.size)]); };
  async function ciso(disco){
    const {sz, r} = await usados(disco), h = new Uint8Array(32768);
    h.set([67,73,83,79]); dv(h).setUint32(4, sz, true); r.forEach((u, i) => h[8+i] = +u);
    return new Blob([h, ...r.flatMap((u, i) => u ? [bloco(disco, i, sz)] : [])]);
  }
  async function wbfs(disco){
    const {sz, r} = await usados(disco), h = new Uint8Array(sz), v = dv(h), dados = [];
    h.set([87,66,70,83]); h[8] = 9; h[9] = 21; h[12] = 1; h.set(await ler(disco, 0, 256), 512);
    r.forEach((u, i) => { if (u) { dados.push(bloco(disco, i, sz)); v.setUint16(768 + i * 2, dados.length); } });
    v.setUint32(4, (dados.length + 1) * sz / 512);
    return new Blob([h, ...dados]);
  }
  async function elfParaDol(a){
    const d = await ler(a), v = dv(d);
    if (v.getUint32(0) !== 0x7F454C46 || d[4] !== 1 || d[5] !== 2 || v.getUint16(18) !== 20) throw new Error('não é um ELF de PowerPC');
    const h = new Uint8Array(256), o = dv(h), partes = [], bss = [];
    let pos = 256, t = 0, s = 0;
    for (let i = 0; i < v.getUint16(44); i++) {
      const p = v.getUint32(28) + i * v.getUint16(42), [tipo, off, , end, tam, mem, flags] = [0,4,8,12,16,20,24].map(k => v.getUint32(p + k));
      if (tipo !== 1) continue;
      if (mem > tam) bss.push([end + tam, end + mem]);
      if (!tam) continue;
      const texto = flags & 1, n = texto ? t++ : s++, alinhado = Math.ceil(tam / 32) * 32;
      if (t > 7 || s > 11) throw new Error('o ELF tem seções demais para um DOL');
      o.setUint32((texto ? 0 : 28) + n * 4, pos); o.setUint32((texto ? 72 : 100) + n * 4, end); o.setUint32((texto ? 144 : 172) + n * 4, alinhado);
      const x = new Uint8Array(alinhado); x.set(d.subarray(off, off + tam)); partes.push(x); pos += alinhado;
    }
    if (bss.length) { const de = Math.min(...bss.map(x => x[0])); o.setUint32(216, de); o.setUint32(220, Math.max(...bss.map(x => x[1])) - de); }
    o.setUint32(224, v.getUint32(24));
    return new Blob([h, ...partes]);
  }

  // ---------- 3DS ----------
  async function tipo3ds(a){
    if (await str(a, 0, 4) === 'Z3DS') return {z:await str(a, 4, 4)};
    // um .cia começa com o tamanho do próprio cabeçalho (0x2020)
    const h = await ler(a, 0, 4);
    if (h.length === 4 && dv(h).getUint32(0, true) === 0x2020) return {m:'CIA\0'};
    return {m:await str(a, 0, 4) === '3DSX' ? '3DSX' : await str(a, 256, 4)};
  }
  const Z = {NCSD:'zcci', NCCH:'zcxi', 'CIA\0':'zcia', '3DSX':'z3dsx'};
  // O Azahar só abre ROM descriptografada. Devolve 'ok', 'cripto' ou 'invalido'
  async function ncch(a, ini){
    if (await str(a, ini + 256, 4) !== 'NCCH') return 'invalido';
    const f = await ler(a, ini + 0x18F, ini + 0x190);
    return !f.length ? 'invalido' : f[0] & 4 ? 'ok' : 'cripto';
  }
  // .cia: cabeçalho, certificados, ticket, TMD e conteúdos, cada parte alinhada em 64 bytes
  async function cia(a){
    const h = await ler(a, 0, 0x2020);
    if (h.length < 0x2020) return 'invalido';
    const v = dv(h), alinhar = n => Math.ceil(n / 64) * 64;
    const tmd = alinhar(0x2020) + alinhar(v.getUint32(8, true)) + alinhar(v.getUint32(12, true));
    let pos = tmd + alinhar(v.getUint32(16, true));
    const t = await ler(a, tmd, tmd + v.getUint32(16, true));
    if (t.length < 4) return 'invalido';
    // o tamanho da assinatura depende do tipo dela
    const cab = {0x10000:0x240, 0x10001:0x140, 0x10002:0x80, 0x10003:0x240, 0x10004:0x140, 0x10005:0x80}[dv(t).getUint32(0)];
    if (!cab || t.length < cab + 0x9C4) return 'invalido';
    const total = dv(t).getUint16(cab + 0x9E);
    if (t.length < cab + 0x9C4 + total * 48) return 'invalido';
    let lidos = 0;
    for (let i = 0; i < total; i++) {
      const c = dv(t.subarray(cab + 0x9C4 + i * 48, cab + 0x9C4 + i * 48 + 48));
      const indice = c.getUint16(4), tam = Number(c.getBigUint64(8));
      // só estão no arquivo os conteúdos marcados no mapa do cabeçalho
      if (!(h[0x20 + (indice >> 3)] & (0x80 >> (indice & 7)))) continue;
      if (c.getUint16(6) & 1) return 'cripto';
      if (pos + tam > a.size) return 'invalido';
      // conteúdos sem NCCH (como DSiWare) só têm o marcador do TMD
      if (await str(a, pos + 256, 4) === 'NCCH' && await ncch(a, pos) !== 'ok') return 'cripto';
      pos += tam; lidos++;
    }
    return lidos ? 'ok' : 'invalido';
  }
  async function estado(a, m){
    if (m === 'CIA\0') return cia(a);
    if (m === 'NCCH') return ncch(a, 0);
    if (m === 'NCSD') return ncch(a, dv(await ler(a, 0x120, 0x124)).getUint32(0, true) * 512);
    return 'ok';
  }
  const AVISO = {
    cripto:'O arquivo está criptografado. O Azahar precisa de uma ROM descriptografada, por isso não ofereço a compactação.',
    invalido:'Não consegui confirmar se o arquivo está descriptografado (incompleto ou fora do padrão), por isso não ofereço a compactação.'
  };
  let zstd;
  const compressor = () => zstd ||= import('https://cdn.jsdelivr.net/npm/@hpcc-js/wasm-zstd@1.17.0/dist/index.js')
    .then(m => m.Zstd.load())
    .catch(() => { zstd = null; throw new Error('não foi possível carregar o compactador; confira a internet'); });
  // Z3DS: cabeçalho, quadros zstd independentes e a tabela de busca no fim
  async function compactar(a, m){
    const z = await compressor();
    const quadro = m === 'CIA\0' ? 32 << 20 : 256 << 10, o = Roms.saida(), n = Math.ceil(a.size / quadro);
    const tabela = new Uint8Array(8 + n * 8 + 9), t = dv(tabela);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const d = await ler(a, i * quadro, (i+1) * quadro), c = z.compress(d, 3).slice();
      t.setUint32(8 + i * 8, c.length, true); t.setUint32(12 + i * 8, d.length, true);
      o.add(c); total += c.length;
    }
    t.setUint32(0, 0x184D2A5E, true); t.setUint32(4, n * 8 + 9, true);
    t.setUint32(8 + n * 8, n, true); t.setUint32(13 + n * 8, 0x8F92EAB1, true);
    const h = new Uint8Array(32), v = dv(h), texto = x => [...x].map(y => y.charCodeAt(0));
    h.set(texto('Z3DS')); h.set(texto(m), 4); h[8] = 1; v.setUint16(10, 32, true);
    v.setBigUint64(16, BigInt(total + tabela.length), true); v.setBigUint64(24, BigInt(a.size), true);
    return new Blob([h, o.blob(), tabela]);
  }
  const EXT3DS = {NCSD:['cci','3ds'], NCCH:['cxi','app'], 'CIA\0':['cia'], '3DSX':['3dsx']};
  // Lê um Z3DS por partes: descompacta só os quadros pedidos, usando a tabela de busca
  async function espiar(a){
    const h = dv(await ler(a, 0, 32)), ini = h.getUint16(10, true) + h.getUint32(12, true);
    const fim = ini + Number(h.getBigUint64(16, true)), pe = dv(await ler(a, fim - 9, fim));
    if (pe.getUint32(5, true) !== 0x8F92EAB1) throw new Error('sem tabela de busca');
    const n = pe.getUint32(0, true), passo = pe.getUint8(4) & 128 ? 12 : 8, t = dv(await ler(a, fim - 9 - n * passo, fim - 9));
    const quadros = [];
    for (let i = 0, c = ini, d = 0; i < n; i++) {
      const tc = t.getUint32(i * passo, true), td = t.getUint32(i * passo + 4, true);
      quadros.push({c, tc, d, td}); c += tc; d += td;
    }
    let atual, dados;
    return {quadros, size:Number(h.getBigUint64(24, true)), slice(de, ate){ return {async arrayBuffer(){
      const partes = [];
      for (const q of quadros) {
        if (q.d + q.td <= de || q.d >= ate) continue;
        if (q !== atual) { dados = fzstd.decompress(await ler(a, q.c, q.c + q.tc)); atual = q; }
        partes.push(dados.slice(Math.max(0, de - q.d), ate - q.d));
      }
      return new Blob(partes).arrayBuffer();
    }}; }};
  }
  // Descompacta um quadro por vez, para não carregar o jogo inteiro na memória
  async function descompactar(a){
    const h = dv(await ler(a, 0, 32)), ini = h.getUint16(10, true) + h.getUint32(12, true);
    const fim = ini + Number(h.getBigUint64(16, true)), total = Number(h.getBigUint64(24, true));
    if (fim > a.size) throw new Error('arquivo compactado incompleto');
    const z = await espiar(a).catch(() => null);
    let blob;
    if (z) {
      const o = Roms.saida();
      for (const q of z.quadros) o.add(fzstd.decompress(await ler(a, q.c, q.c + q.tc)));
      blob = o.blob();
    } else blob = new Blob([fzstd.decompress(await ler(a, ini, fim))]); // sem tabela de busca
    if (blob.size !== total) throw new Error('arquivo compactado incompleto');
    return blob;
  }
  // Identifica uma ROM (compactada ou não) e confere a criptografia
  async function analisar(a){
    const {z, m} = await tipo3ds(a), tipo = z || m;
    if (!EXT3DS[tipo]) return {m:tipo, z};
    let e = 'invalido';
    try { e = await estado(z ? await espiar(a) : a, tipo); } catch {}
    return {m:tipo, z, estado:e};
  }

  // ---------- Pacotes do Azahar (.bcci, .bcxi, .bcia): um tar sem compressão ----------
  async function ehTar(a){
    const h = await ler(a, 0, 512);
    if (h.length < 512) return false;
    if (String.fromCharCode(...h.subarray(257, 262)) === 'ustar') return true;
    // o tar antigo não tem a marca: confere a soma do cabeçalho
    const soma = parseInt(String.fromCharCode(...h.subarray(148, 156)), 8);
    return soma === h.reduce((s, x, i) => s + (i >= 148 && i < 156 ? 32 : x), 0);
  }
  async function abrirTar(a){
    const itens = [], txt = u => new TextDecoder().decode(u).split('\0')[0];
    let longo;
    for (let p = 0; p + 512 <= a.size;) {
      const h = await ler(a, p, p + 512);
      if (!h[0]) break;
      // tamanho em octal ou, em arquivos muito grandes, em base 256
      const tam = h[124] & 128 ? h.subarray(125, 136).reduce((n, x) => n * 256 + x, 0) : parseInt(txt(h.subarray(124, 136)), 8);
      if (!Number.isInteger(tam) || p + 512 + tam > a.size) throw new Error('pacote incompleto ou corrompido');
      const tipo = String.fromCharCode(h[156]), dados = a.slice(p + 512, p + 512 + tam);
      if (tipo === 'L') longo = txt(await ler(dados));
      else {
        if (tipo === '0' || tipo === '\0') {
          const prefixo = txt(h.subarray(345, 500)), nome = longo || (prefixo ? prefixo + '/' : '') + txt(h.subarray(0, 100));
          itens.push({nome:nome.split('/').pop(), blob:dados});
        }
        longo = undefined;
      }
      p += 512 + Math.ceil(tam / 512) * 512;
    }
    return itens;
  }
  function criarTar(itens){
    const partes = [], cod = new TextEncoder();
    for (const {nome, blob} of itens) {
      const n = cod.encode(nome), h = new Uint8Array(512);
      if (n.length > 100) throw new Error('nome longo demais dentro do pacote: ' + nome);
      if (blob.size >= 8 ** 11) throw new Error('arquivo grande demais para o pacote: ' + nome);
      const por = (p, t) => h.set(cod.encode(t), p), oct = (p, v, d) => por(p, v.toString(8).padStart(d, '0'));
      h.set(n); oct(100, 0o644, 7); oct(108, 0, 7); oct(116, 0, 7); oct(124, blob.size, 11); oct(136, 0, 11);
      por(148, '        '); por(156, '0'); por(257, 'ustar'); por(263, '00');
      oct(148, h.reduce((s, x) => s + x, 0), 6); h[154] = 0;
      partes.push(h, blob, new Uint8Array((512 - blob.size % 512) % 512));
    }
    return new Blob([...partes, new Uint8Array(1024)]);
  }
  // Abre o pacote e identifica cada ROM pelo conteúdo
  async function pacote(a){
    const itens = await abrirTar(a);
    for (const i of itens) {
      Object.assign(i, await analisar(i.blob));
    }
    const roms = itens.filter(i => i.estado), principais = roms.filter(i => i.m !== 'CIA\0');
    if (!roms.length) throw new Error('o pacote não tem nenhuma ROM de 3DS reconhecida');
    if (principais.length > 1 || principais[0]?.m === '3DSX') throw new Error('o pacote só pode ter um jogo principal (.cci ou .cxi)');
    const ext = !principais.length ? 'bcia' : principais[0].m === 'NCSD' ? 'bcci' : 'bcxi';
    return {itens, roms, ext};
  }
  async function opcoesPacote(a){
    const {roms, ext} = await pacote(a), E = ext.toUpperCase(), lista = {};
    const ruim = roms.find(i => i.estado !== 'ok'), soltos = roms.filter(i => !i.z);
    if (soltos.length && !ruim) lista[ext + ':z'] = E + ' (compactado)';
    if (soltos.length < roms.length) lista[ext + ':u'] = E + ' (descompactado)';
    lista['zip:pacote'] = 'ZIP com os arquivos do pacote';
    return {lista, nota:ruim && ruim.nome + ': ' + AVISO[ruim.estado]};
  }
  // O tar guarda nomes de até 100 bytes: corta o meio do nome sem perder a extensão
  function encurtar(nome, usados){
    const tam = t => new TextEncoder().encode(t).length;
    if (tam(nome) <= 100) return nome;
    const ext = nome.slice(nome.lastIndexOf('.')), letras = [...nome.slice(0, -ext.length)];
    for (let n = 1;; n++) {
      const fim = (n > 1 ? '~' + n : '') + ext, base = [...letras];
      while (tam(base.join('') + fim) > 100) base.pop();
      const curto = base.join('') + fim;
      if (!usados.some(u => u.toLowerCase() === curto.toLowerCase())) return curto;
    }
  }
  // Compacta ou descompacta as ROMs (compacto indefinido: mantém) e junta no tar
  async function montar(itens, compacto){
    const novos = [];
    for (const i of itens) {
      let {nome, blob} = i, z = !!i.z;
      if (i.estado && compacto !== undefined && compacto !== z) {
        if (compacto && i.estado !== 'ok') throw new Error(nome + ': ' + AVISO[i.estado]);
        blob = compacto ? await compactar(blob, i.m) : await descompactar(blob);
        z = compacto;
      }
      if (i.estado) {
        // o Azahar reconhece cada item do pacote pela extensão
        const validas = z ? [Z[i.m]] : EXT3DS[i.m].filter(e => e !== 'app'), atual = nome.split('.').pop().toLowerCase();
        if (!validas.includes(atual)) nome = nome.replace(/\.[^.]+$/, '') + '.' + validas[0];
      }
      nome = encurtar(nome, novos.map(n => n.nome));
      if (novos.some(n => n.nome.toLowerCase() === nome.toLowerCase())) throw new Error('o pacote teria dois arquivos chamados ' + nome);
      novos.push({nome, blob});
    }
    return criarTar(novos);
  }
  async function converterPacote(a, para, base){
    const {itens} = await pacote(a);
    if (para === 'zip:pacote') return itens.map(({nome, blob}) => ({nome, blob}));
    return um(base, para.split(':')[0], await montar(itens, para.endsWith(':z')));
  }
  // Arquivos soltos que podem entrar em um pacote novo
  async function candidatos(arquivos){
    const r = [];
    for (const a of arquivos) {
      try {
        if (await ehTar(a)) continue;
        const x = await analisar(a);
        if (x.estado && x.m !== '3DSX') r.push({...x, nome:a.name, blob:a, principal:x.m !== 'CIA\0', motivo:x.estado === 'ok' ? '' : AVISO[x.estado]});
      } catch {}
    }
    return r;
  }
  async function criarPacote(itens, compacto){
    const principais = itens.filter(i => i.principal), ruim = itens.find(i => i.estado !== 'ok');
    if (itens.length < 2) throw new Error('marque pelo menos dois arquivos');
    if (itens.length > 50) throw new Error('o pacote aceita no máximo 50 arquivos');
    if (principais.length > 1) throw new Error('marque só um jogo principal (.3ds, .cci ou .cxi)');
    if (ruim) throw new Error(ruim.nome + ': ' + ruim.motivo);
    const ext = !principais.length ? 'bcia' : principais[0].m === 'NCSD' ? 'bcci' : 'bcxi';
    // o jogo principal vai primeiro; sem compactar, o que já está compactado continua assim
    const ordem = [...principais, ...itens.filter(i => !i.principal)];
    return {ext, blob:await montar(ordem, compacto || undefined)};
  }

  // ---------- Xbox ----------
  async function particao(a){
    for (const o of [0, 0x18300000, 0x0FD90000, 0x02080000])
      if (await str(a, o + 0x10000, 20) === 'MICROSOFT*XBOX*MEDIA') return o;
  }

  async function opcoes(j, con){
    const a = j.arquivo, t = j.tipo;
    if (j.falta.length) return nao('Anexe também: ' + j.falta.join(', '));
    if (t === 'm3u') return {lista:{zip:'M3U + discos em um ZIP'}};
    if (con.id === 'dreamcast') {
      if (t === 'gdi') return j.extras.length ? {lista:{chd:'CHD'}} : nao('O .gdi não lista nenhuma faixa.');
      if (t === 'chd') {
        const c = await Chd.abrir(a);
        return c.gd ? {lista:{gdi:'GDI + faixas em ZIP'}} : c.dvd ? nao() : {lista:{bincue:'BIN + CUE em ZIP'}};
      }
      return nao();
    }
    if (con.id === 'nds') {
      const h = await ler(a, 0, 352);
      return h[348] === 0x56 && h[349] === 0xCF ? ops(h[18] & 2 ? ['nds','srl','ids','dsi'] : ['nds','srl','ids'], t) : nao('O conteúdo não parece uma ROM de Nintendo DS.');
    }
    if (con.id === '3ds') {
      if (await ehTar(a)) return opcoesPacote(a);
      const {z, m} = await tipo3ds(a), l = EXT3DS[z || m];
      if (!l) return nao();
      if (z) {
        const {estado:e} = await analisar(a);
        return {lista:Object.fromEntries(l.map(x => [x, x.toUpperCase() + ' (descompactado)'])),
          nota:e === 'ok' ? undefined : e === 'cripto' ? 'Atenção: o conteúdo compactado está criptografado e o Azahar não vai abrir.' : 'Atenção: não consegui confirmar se o conteúdo está descriptografado.'};
      }
      const c = Z[m], e = await estado(a, m);
      if (e === 'ok') return ops(l, t, {[c]:c.toUpperCase() + ' (compactado)'});
      const r = ops(l, t);
      return r.lista ? {...r, nota:AVISO[e]} : nao(AVISO[e]);
    }
    if (con.id === 'xbox') {
      if (t === 'xbe') return nao();
      const o = await particao(a);
      return o === undefined ? nao('Não encontrei um disco de Xbox neste arquivo.') : ops(o ? ['xiso'] : ['xiso','iso'], t);
    }
    // GameCube e Wii
    if (t === 'elf') return {lista:{dol:'DOL'}};
    if (/\.nkit\./i.test(j.nome) || ['dol','wad','rvz','wia'].includes(t)) return nao();
    const d = await abrirDisco(a), wii = con.id === 'wii';
    const disco = d.disco || await d.extrair(), h = await ler(disco, 0, 544);
    if (h.length < 32 || dv(h).getUint32(wii ? 24 : 28) !== (wii ? 0x5D1C9EA3 : 0xC2339F3D)) return nao('O conteúdo não parece um disco de ' + con.nome + '.');
    if (String.fromCharCode(...h.subarray(512, 516)) === 'NKIT') return nao();
    const saidas = wii ? ['iso','wbfs','ciso','gcz'] : ['iso','gcm','ciso','gcz'];
    return ops(saidas.filter(e => !(d.tipo === 'iso' && ['iso','gcm'].includes(e) && (wii || e === t))), d.tipo === 'iso' ? t : d.tipo);
  }

  async function converter(j, para, base, con){
    const a = j.arquivo;
    if (para === 'zip') return [a, ...j.extras].map(f => ({nome:f.name, blob:f}));
    if (con.id === 'dreamcast') {
      if (para === 'gdi') return chdParaGdi({...j, base});
      if (para === 'chd') return um(base, 'chd', await gdiParaChd(j));
      const r = await Chd.extrair(await Chd.abrir(a));
      return [{nome:base + '.bin', blob:r.bin}, {nome:base + '.cue', blob:r.cue(base + '.bin')}];
    }
    if (con.id === '3ds') {
      if (await ehTar(a)) return converterPacote(a, para, base);
      if ((await tipo3ds(a)).z) return um(base, para, await descompactar(a));
    }
    if (con.id === '3ds' && Object.values(Z).includes(para)) return um(base, para, await compactar(a, (await tipo3ds(a)).m));
    if (con.id === 'xbox') return um(base, para, a.slice(await particao(a)));
    if (con.id === 'gamecube' || con.id === 'wii') {
      if (para === 'dol') return um(base, 'dol', await elfParaDol(a));
      const d = await abrirDisco(a), disco = d.disco || await d.extrair();
      const blob = para === 'ciso' ? await ciso(disco) : para === 'wbfs' ? await wbfs(disco) : para === 'gcz' ? await gcz(disco) : disco;
      return um(base, para, blob);
    }
    return um(base, para, a); // DS e 3DS sem compactação: mesmos dados
  }
  return {opcoes, converter, candidatos, criarPacote};
})();
