// Camada de serviço: detecta e converte imagens
const canWebp = document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
const Imagens = {
  nomes: {png:'PNG', jpg:'JPG', webp:'WEBP', gif:'GIF', bmp:'BMP', svg:'SVG', pdf:'PDF'},
  entradas: ['png','jpg','webp','gif','bmp','svg'],
  saidas: de => de ? ['png','jpg','webp','pdf'].filter(f => f !== de && (f !== 'webp' || canWebp)) : [],

  async detectar(arq){
    const t = new TextDecoder('latin1').decode(await arq.slice(0,2048).arrayBuffer());
    if (t.slice(1,4) === 'PNG') return 'png';
    if (t.startsWith('\xFF\xD8\xFF')) return 'jpg';
    if (t.startsWith('RIFF') && t.slice(8,12) === 'WEBP') return 'webp';
    if (t.startsWith('GIF8')) return 'gif';
    if (t.startsWith('BM')) return 'bmp';
    return /<svg[\s>]/i.test(t) ? 'svg' : '';
  },

  async ler(arq, tipo){
    const url = URL.createObjectURL(tipo === 'svg' ? new Blob([arq], {type:'image/svg+xml'}) : arq);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch { throw new Error('imagem inválida ou formato escolhido errado'); }
    finally { URL.revokeObjectURL(url); }
  },

  async converter(img, para, {largura, qualidade = .92} = {}){
    const c = document.createElement('canvas');
    const w0 = img.naturalWidth || 1024, h0 = img.naturalHeight || 1024;
    c.width = largura > 0 ? Math.round(largura) : w0;
    c.height = Math.max(1, Math.round(h0 * c.width / w0));
    const g = c.getContext('2d');
    // JPG e PDF não têm transparência: fundo branco
    if (para === 'jpg' || para === 'pdf') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(img, 0, 0, c.width, c.height);
    if (para === 'pdf') {
      const w = c.width * .75, h = c.height * .75;
      const pdf = new jspdf.jsPDF({unit:'pt', format:[w,h], orientation:w > h ? 'l' : 'p'});
      pdf.addImage(c.toDataURL('image/jpeg', qualidade), 'JPEG', 0, 0, w, h);
      return pdf.output('blob');
    }
    const tipo = 'image/' + (para === 'jpg' ? 'jpeg' : para);
    const blob = await new Promise(r => c.toBlob(r, tipo, qualidade));
    if (!blob) throw new Error('imagem grande demais para este aparelho');
    return blob;
  }
};
