// Camada de serviço: detecta, lê e converte arquivos de texto
const Texto = {
  nomes: {txt:'Texto (TXT)', md:'Markdown', html:'HTML', pdf:'PDF', docx:'Word (DOCX)'},
  entradas: ['txt','md','html'],
  saidas: de => de ? ['txt','md','html','pdf','docx'].filter(f => f !== de) : [],

  async detectar(arq){
    const b = new Uint8Array(await arq.arrayBuffer());
    const ini = new TextDecoder().decode(b.subarray(0,1024));
    if (b.subarray(0,4096).includes(0) || ini.startsWith('%PDF') || ini.startsWith('PK')) return '';
    const ext = arq.name.split('.').pop().toLowerCase();
    if (ext === 'md' || ext === 'markdown') return 'md';
    if (ext === 'html' || ext === 'htm' || /^\s*(<!doctype html|<html)/i.test(ini)) return 'html';
    return ext === 'txt' ? 'txt' : '';
  },

  // Todo arquivo de entrada vira HTML limpo
  async ler(arq, tipo){
    const bytes = await arq.arrayBuffer();
    let t;
    try { t = new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
    catch { t = new TextDecoder('windows-1252').decode(bytes); }
    if (tipo === 'txt') return t.split(/\r?\n/).map(l => '<p>' + (Util.esc(l) || '<br>') + '</p>').join('');
    return DOMPurify.sanitize(tipo === 'md' ? marked.parse(t) : t);
  },

  // Lista de blocos {nivel, texto}
  blocos(html){
    const corpo = new DOMParser().parseFromString(html, 'text/html').body;
    corpo.querySelectorAll('br').forEach(br => br.replaceWith('\u0001'));
    const saida = [];
    const andar = no => {
      let solto = '';
      const soltar = () => { if (solto.trim()) saida.push({nivel:0, texto:solto.trim()}); solto = ''; };
      for (const n of no.childNodes) {
        if (n.nodeType === 3) { solto += n.textContent.replace(/\s+/g,' '); continue; }
        if (n.nodeType !== 1) continue;
        const t = n.tagName;
        if (/^(A|B|I|EM|STRONG|SPAN|CODE|U|S|DEL|SUP|SUB|MARK|SMALL)$/.test(t)) { solto += n.textContent; continue; }
        soltar();
        const h = t.match(/^H([1-6])$/);
        if (h) saida.push({nivel:Math.min(+h[1],3), texto:n.textContent.trim()});
        else if (t === 'P' || t === 'PRE') saida.push({nivel:0, texto:n.textContent.replace(/[\n\u0001]$/,'')});
        else if (t === 'TR') saida.push({nivel:0, texto:[...n.cells].map(c => c.textContent.trim()).join(' | ')});
        else if (t === 'LI') {
          const c = n.cloneNode(true);
          c.querySelectorAll('ul,ol').forEach(x => x.remove());
          const marca = no.tagName === 'OL' ? ([...no.children].indexOf(n) + (no.start || 1)) + '. ' : '• ';
          saida.push({nivel:0, texto:marca + c.textContent.trim()});
          n.querySelectorAll(':scope>ul,:scope>ol').forEach(andar);
        } else andar(n);
      }
      soltar();
    };
    andar(corpo);
    return saida.map(x => ({...x, texto:x.texto.replace(/\u0001/g, '\n')}));
  },

  async converter(html, para){
    const blob = (c, t) => new Blob([c], {type:t});
    if (para === 'html') return blob('<!doctype html><meta charset="utf-8"><body>' + html + '</body>', 'text/html');
    const b = Texto.blocos(html);
    if (para === 'txt') return blob(b.map(x => x.texto).join('\n'), 'text/plain');
    if (para === 'md') return blob(b.map(x => (x.nivel ? '#'.repeat(x.nivel) + ' ' : '') + x.texto.replace(/^• /,'- ')).join('\n\n'), 'text/markdown');
    if (para === 'docx') {
      const children = b.flatMap(x => x.texto.split('\n').map(linha => new docx.Paragraph({text:linha, heading:x.nivel ? docx.HeadingLevel['HEADING_' + x.nivel] : undefined})));
      return docx.Packer.toBlob(new docx.Document({sections:[{children}]}));
    }
    const pdf = new jspdf.jsPDF({unit:'pt', format:'a4'});
    let y = 56;
    for (const x of b) {
      const tam = [11,20,16,13][x.nivel];
      pdf.setFont('helvetica', x.nivel ? 'bold' : 'normal').setFontSize(tam);
      // as fontes padrão do PDF só cobrem Latin-1
      const limpo = x.texto.replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[–—]/g,'-').replace(/•/g,'-').replace(/…/g,'...').replace(/\t/g,'    ').replace(/[^\n\x20-\xff]/g,'?');
      for (const linha of pdf.splitTextToSize(limpo, 483)) {
        if (y > 786) { pdf.addPage(); y = 56; }
        pdf.text(linha, 56, y); y += tam * 1.4;
      }
      y += 6;
    }
    return pdf.output('blob');
  }
};
