// Camada de serviço: documentos. Reaproveita Texto para gerar as saídas
const Documentos = {
  nomes: {pdf:'PDF', docx:'Word (DOCX)', odt:'OpenDocument (ODT)', txt:'Texto (TXT)', md:'Markdown', html:'HTML'},
  entradas: ['pdf','docx','odt'],
  saidas: de => de ? ['pdf','docx','txt','md','html'].filter(f => f !== de) : [],

  async detectar(arq){
    const txt = new TextDecoder('latin1').decode(await arq.arrayBuffer());
    if (txt.slice(0,1024).includes('%PDF-')) return 'pdf';
    if (!txt.startsWith('PK')) return '';
    if (txt.includes('word/document.xml')) return 'docx';
    return txt.includes('opendocument.text') ? 'odt' : '';
  },

  async ler(arq, tipo){
    const dados = await arq.arrayBuffer();
    if (tipo === 'docx') return DOMPurify.sanitize((await mammoth.convertToHtml({arrayBuffer:dados})).value);
    if (tipo === 'odt') {
      const xml = await (await JSZip.loadAsync(dados)).file('content.xml').async('string');
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const texto = no => [...no.childNodes].map(n => {
        if (n.nodeType === 3) return n.textContent;
        if (n.localName === 's') return ' '.repeat(+n.getAttribute('text:c') || 1);
        if (n.localName === 'tab') return '\t';
        if (n.localName === 'line-break') return '\n';
        if (n.localName === 'note' || n.localName === 'annotation') return '';
        return texto(n);
      }).join('');
      return [...doc.getElementsByTagName('office:text')[0].querySelectorAll('*')]
        .filter(n => n.localName === 'p' || n.localName === 'h')
        .map(n => {
          const tag = n.localName === 'h' ? 'h' + Math.min(+n.getAttribute('text:outline-level') || 1, 3) : 'p';
          return '<' + tag + '>' + Util.esc(texto(n)) + '</' + tag + '>';
        }).join('');
    }
    const pdf = await pdfjsLib.getDocument({data:dados}).promise;
    let html = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const itens = (await (await pdf.getPage(i)).getTextContent()).items;
      html += itens.map(t => t.str + (t.hasEOL ? '\n' : '')).join('').split('\n')
        .filter(l => l.trim()).map(l => '<p>' + Util.esc(l) + '</p>').join('');
    }
    if (!html) throw new Error('o PDF não tem texto para extrair (parece escaneado)');
    return html;
  },

  converter: (html, para) => Texto.converter(html, para)
};
