// Camada de serviço: ROMs de cartucho e de Famicom Disk System
const Cartuchos = (() => {
  const ler = async (arq, ini = 0, fim = arq.size) => new Uint8Array(await arq.slice(ini, fim).arrayBuffer());
  const texto = async (arq, ini, n) => String.fromCharCode(...await ler(arq, ini, ini + n));
  const lista = (exts, atual) => {
    const ok = exts.filter(e => e !== atual);
    return ok.length ? {lista:Object.fromEntries(ok.map(e => [e, e.toUpperCase()]))} : {aviso:'Este arquivo já está no formato certo para o emulador.'};
  };
  const invalido = nome => ({aviso:'O conteúdo não parece uma ROM de ' + nome + '.'});
  const temCabecalho = arq => arq.size % 1024 === 512;
  const ehSmd = async arq => { const b = await ler(arq, 8, 10); return arq.size % 16384 === 512 && b[0] === 0xAA && b[1] === 0xBB; };

  // Placas UNIF e o mapper iNES equivalente (só os mais comuns)
  const PLACAS = {0:'NROM NROM-128 NROM-256', 1:'SLROM SNROM SKROM SGROM SBROM SCROM SEROM SL1ROM', 2:'UNROM UOROM', 3:'CNROM', 4:'TLROM TKROM TGROM TBROM TFROM TSROM TVROM', 7:'AOROM ANROM AMROM AN1ROM', 66:'GNROM MHROM'};

  async function inesParaUnif(arq){
    const d = await ler(arq), nes2 = (d[7] & 12) === 8;
    const sujo = !nes2 && d.slice(12, 16).some(x => x);
    const mapper = d[6] >> 4 | (sujo ? 0 : d[7] & 240) | (nes2 ? (d[8] & 15) << 8 : 0);
    const prg = d[4] * 16384, chr = d[5] * 8192, bateria = d[6] & 2;
    if (d[6] & 4 || (nes2 && (d[8] >> 4 || d[9]))) throw new Error('este .nes usa recursos sem equivalente no UNIF');
    if (!prg || d.length < 16 + prg + chr) throw new Error('.nes incompleto');
    const placa = {0:prg > 16384 ? 'NROM-256' : 'NROM-128', 1:bateria ? (chr ? 'SKROM' : 'SNROM') : (chr ? 'SLROM' : 'SGROM'),
      2:prg > 131072 ? 'UOROM' : 'UNROM', 3:'CNROM', 4:chr ? (bateria ? 'TKROM' : 'TLROM') : 'TGROM', 7:'AOROM', 66:'GNROM'}[mapper];
    if (!placa) throw new Error('o mapper ' + mapper + ' ainda não é suportado na conversão para UNIF');
    const bytes = t => new TextEncoder().encode(t);
    const bloco = (id, dados) => { const h = new Uint8Array(8); h.set(bytes(id)); new DataView(h.buffer).setUint32(4, dados.length, true); return [h, dados]; };
    const topo = new Uint8Array(32); topo.set(bytes('UNIF')); topo[4] = 4;
    const partes = [topo, ...bloco('MAPR', bytes('NES-' + placa + '\0')), ...bloco('PRG0', d.subarray(16, 16 + prg))];
    if (chr) partes.push(...bloco('CHR0', d.subarray(16 + prg, 16 + prg + chr)));
    partes.push(...bloco('MIRR', new Uint8Array([d[6] & 8 ? 4 : d[6] & 1])));
    if (bateria) partes.push(...bloco('BATR', new Uint8Array([1])));
    return new Blob(partes);
  }

  async function unifParaInes(arq){
    const d = await ler(arq), v = new DataView(d.buffer), blocos = {};
    for (let p = 32; p + 8 <= d.length;) {
      const id = String.fromCharCode(...d.subarray(p, p + 4)), n = v.getUint32(p + 4, true);
      if (p + 8 + n > d.length) throw new Error('UNIF incompleto');
      blocos[id] = d.subarray(p + 8, p + 8 + n); p += 8 + n;
    }
    const placa = String.fromCharCode(...(blocos.MAPR || [])).split('\0')[0].replace(/^(NES|HVC)-/, '');
    const mapper = Object.keys(PLACAS).find(m => PLACAS[m].split(' ').includes(placa));
    if (mapper === undefined) throw new Error('a placa ' + (placa || 'desconhecida') + ' ainda não é suportada');
    const juntar = tipo => [...'0123456789ABCDEF'].map(i => blocos[tipo + i]).filter(Boolean);
    const prg = juntar('PRG'), chr = juntar('CHR'), tam = l => l.reduce((s, b) => s + b.length, 0);
    const np = tam(prg) / 16384, nc = tam(chr) / 8192, m = blocos.MIRR?.[0];
    if (!np || !Number.isInteger(np) || !Number.isInteger(nc) || np > 255 || nc > 255) throw new Error('tamanho de PRG ou CHR não suportado');
    const h = new Uint8Array(16);
    h.set([78,69,83,26,np,nc]);
    h[6] = (mapper & 15) << 4 | (m === 4 ? 8 : m === 1 ? 1 : 0) | (blocos.BATR ? 2 : 0);
    h[7] = mapper & 240;
    return new Blob([h, ...prg, ...chr]);
  }

  async function fds(arq){
    const com = await texto(arq, 0, 4) === 'FDS\x1a', dados = com ? arq.slice(16) : arq;
    if (!dados.size || dados.size % 65500) throw new Error('tamanho de disco FDS inválido');
    if (com) return {chave:'fds', rotulo:'FDS sem cabeçalho', blob:dados};
    const h = new Uint8Array(16); h.set([70,68,83,26, dados.size / 65500]);
    return {chave:'fds', rotulo:'FDS com cabeçalho', blob:new Blob([h, dados])};
  }

  // MDX: 4 bytes no início, 1 no fim e os dados com XOR 0x40
  async function mdx(arq){
    const d = (await ler(arq)).slice(4, -1).map(x => x ^ 0x40);
    if (String.fromCharCode(...d.subarray(256, 272)).indexOf('SEGA') < 0) throw new Error('o .mdx não gerou uma ROM de Mega Drive válida');
    return new Blob([d]);
  }

  async function opcoes(j, con){
    const a = j.arquivo, t = j.tipo;
    if (con.id === 'nes') {
      const h = await texto(a, 0, 4);
      if (h === 'NES\x1a') {
        try { await inesParaUnif(a); } catch (e) { return {aviso:'Sem conversão disponível: ' + e.message + '.'}; }
        return lista(['unf','unif'], t);
      }
      if (h === 'UNIF') {
        // .nes só aparece quando a placa tem equivalente; unf e unif são sempre possíveis
        const ines = await unifParaInes(a).then(() => ['nes'], () => []);
        return lista([...ines,'unf','unif'], t);
      }
      if (h === 'FDS\x1a' || await texto(a, 1, 14) === '*NINTENDO-HVC*') { const r = await fds(a); return {lista:{[r.chave]:r.rotulo}}; }
      return {aviso:'ROM sem um cabeçalho reconhecido. Não é possível converter com segurança.'};
    }
    if (con.id === 'snes') {
      return lista(['sfc','smc'], t);
    }
    if (con.id === 'megadrive') {
      if (t === 'mdx') { const r = await mdx(a); return lista(r.size % 16384 ? ['md','gen','bin'] : ['md','gen','bin','smd'], t); }
      if (await ehSmd(a)) return lista(['md','gen','bin'], t);
      if (!(await texto(a, 256, 16)).includes('SEGA')) return invalido(con.nome);
      return lista(a.size % 16384 ? ['md','gen','bin'] : ['md','gen','bin','smd'], t);
    }
    if (con.id === 'gbc') return (await ler(a, 260, 264)).join() === '206,237,102,102' ? lista(['gb','gbc','cgb','sgb'], t) : invalido('Game Boy');
    return (await ler(a, 178, 179))[0] === 0x96 ? lista(['gba','agb','bin'], t) : invalido(con.nome);
  }

  // SMD guarda blocos de 16 KB com os bytes ímpares antes dos pares
  async function smd(arq, desfazer){
    const d = await ler(arq, desfazer ? 512 : 0), r = new Uint8Array(d.length);
    for (let b = 0; b < d.length; b += 16384)
      for (let i = 0; i < 8192; i++) {
        if (desfazer) { r[b + 2*i + 1] = d[b + i]; r[b + 2*i] = d[b + 8192 + i]; }
        else { r[b + i] = d[b + 2*i + 1]; r[b + 8192 + i] = d[b + 2*i]; }
      }
    if (desfazer) return new Blob([r]);
    const h = new Uint8Array(512);
    h.set([d.length / 16384 & 255, 3]); h.set([0xAA, 0xBB, 6], 8);
    return new Blob([h, r]);
  }

  async function converter(j, para, con){
    let a = j.arquivo;
    if (con.id === 'nes') {
      const h = await texto(a, 0, 4);
      if (h === 'NES\x1a') return para === 'nes' ? a : inesParaUnif(a);
      if (h === 'UNIF') return para === 'nes' ? unifParaInes(a) : a;
      return (await fds(a)).blob;
    }
    if (j.tipo === 'mdx') a = await mdx(a);
    if (con.id === 'snes') return temCabecalho(a) ? a.slice(512) : a;
    if (con.id === 'megadrive') {
      if (j.tipo !== 'mdx' && await ehSmd(a)) return smd(a, true);
      if (para === 'smd') return smd(a, false);
    }
    return a; // mesmos dados, só muda a extensão
  }
  return {opcoes, converter};
})();
