// Camada de serviço: ordem dos bytes de ROMs de Nintendo 64
const N64 = (() => {
  // O formato é identificado pelo cabeçalho, porque a extensão pode estar errada
  const ORDEM = {'80371240':'z64', '40123780':'n64', '37804012':'v64'};
  const TROCA = {z64:[0,1,2,3], n64:[3,2,1,0], v64:[1,0,3,2]};
  async function formato(arq){
    const b = new Uint8Array(await arq.slice(0, 4).arrayBuffer());
    const f = ORDEM[[...b].map(x => x.toString(16).padStart(2, '0')).join('')];
    if (!f || arq.size % 4) throw new Error('não parece uma ROM de Nintendo 64 válida');
    return f;
  }
  async function converter(arq, para){
    if (!TROCA[para]) throw new Error('formato não suportado');
    const de = await formato(arq), partes = [];
    for (let p = 0; p < arq.size; p += 4194304) {
      const d = new Uint8Array(await arq.slice(p, p + 4194304).arrayBuffer()), r = new Uint8Array(d.length);
      for (let i = 0; i < d.length; i += 4)
        for (let k = 0; k < 4; k++) r[i + TROCA[para][k]] = d[i + TROCA[de][k]];
      partes.push(new Blob([r]));
    }
    return new Blob(partes);
  }
  return {formato, converter};
})();
