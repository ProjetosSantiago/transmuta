// Converte fora da tela principal. O progresso é estimado pelos bytes lidos da entrada.
self.window = self; // chd.js procura window.fzstd
try { importScripts('https://cdn.jsdelivr.net/npm/fzstd@0.1.1/umd/index.js'); } catch {}
importScripts('core/consoles.js', 'servicos/roms.js', 'servicos/chd.js', 'servicos/n64.js', 'servicos/cartuchos.js', 'servicos/outros.js');
const ler = Blob.prototype.arrayBuffer;
let total = 0, lidos = 0, ultimo = -1;
Blob.prototype.arrayBuffer = function(){
  lidos += this.size;
  const p = Math.min(99, Math.floor(lidos * 100 / total));
  if (p > ultimo) postMessage({progresso:ultimo = p});
  return ler.call(this);
};
onmessage = async ({data:{metodo, args, tamanho}}) => {
  total = tamanho || 1;
  try { postMessage({pronto:await Tarefas[metodo](...args)}); }
  catch (e) { postMessage({erro:e.message}); }
};
const Tarefas = {
  async converter(j, para, base, con, empacota){
    const itens = await Roms.converter(j, para, base, con);
    return empacota || itens.length > 1 ? Roms.zip(itens) : itens[0].blob;
  },
  async pacote(itens, compactar){ return (await Outros.criarPacote(itens, compactar)).blob; }
};
