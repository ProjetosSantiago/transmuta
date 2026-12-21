// Camada de serviço: detecta, lê e converte planilhas
const Planilhas = {
  nomes: {xlsx:'Excel (XLSX)', xls:'Excel 97 (XLS)', ods:'OpenDocument (ODS)', csv:'CSV', json:'JSON', html:'HTML', pdf:'PDF'},
  entradas: ['xlsx','xls','ods','csv','json'],
  saidas: de => de ? ['xlsx','ods','csv','json','html','pdf'].filter(f => f !== de) : [],

  async detectar(arq){
    const b = new Uint8Array(await arq.arrayBuffer());
    const ext = arq.name.split('.').pop().toLowerCase();
    const txt = new TextDecoder('latin1').decode(b);
    if (txt.startsWith('PK')) {
      if (txt.includes('xl/workbook')) return 'xlsx';
      return txt.includes('opendocument.spreadsheet') ? 'ods' : '';
    }
    if (txt.startsWith('\xD0\xCF\x11\xE0')) return ext === 'xls' ? 'xls' : '';
    if (b.subarray(0,4096).includes(0)) return '';
    if (ext === 'json') return 'json';
    return ext === 'csv' ? 'csv' : '';
  },

  async ler(arq, tipo){
    if (tipo === 'json') {
      const dados = JSON.parse((await arq.text()).replace(/^\uFEFF/,''));
      const wb = XLSX.utils.book_new();
      const abas = !Array.isArray(dados) && Object.values(dados).every(Array.isArray) ? dados : {Dados: [].concat(dados)};
      let i = 0;
      for (const [nome, linhas] of Object.entries(abas)) {
        const ws = Array.isArray(linhas[0]) ? XLSX.utils.aoa_to_sheet(linhas) : XLSX.utils.json_to_sheet(linhas);
        const seguro = nome.replace(/[\\\/?*\[\]:]/g,'_').slice(0,28) || 'Aba';
        XLSX.utils.book_append_sheet(wb, ws, wb.SheetNames.includes(seguro) ? seguro + '_' + (++i) : seguro);
      }
      return wb;
    }
    if (tipo === 'csv') {
      const bytes = await arq.arrayBuffer();
      let texto;
      try { texto = new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
      catch { texto = new TextDecoder('windows-1252').decode(bytes); }
      return XLSX.read(texto, {type:'string', raw:true});
    }
    return XLSX.read(await arq.arrayBuffer(), {cellDates:true});
  },

  converter(wb, para, aba){
    const linhas = n => XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, raw:false, defval:''});
    const blob = (c, t) => new Blob([c], {type:t});
    if (para === 'xlsx' || para === 'ods')
      return blob(XLSX.write(wb, {bookType:para, type:'array'}), 'application/octet-stream');
    if (para === 'csv')
      return blob('\uFEFF' + XLSX.utils.sheet_to_csv(wb.Sheets[aba], {FS:';'}), 'text/csv');
    if (para === 'json') {
      const obj = n => XLSX.utils.sheet_to_json(wb.Sheets[n], {defval:null});
      const r = wb.SheetNames.length === 1 ? obj(wb.SheetNames[0]) : Object.fromEntries(wb.SheetNames.map(n => [n, obj(n)]));
      return blob(JSON.stringify(r, null, 2), 'application/json');
    }
    if (para === 'html') {
      const tabelas = wb.SheetNames.map(n => '<h2>' + Util.esc(n) + '</h2><table border="1">' +
        linhas(n).map(l => '<tr>' + l.map(c => '<td>' + Util.esc(c) + '</td>').join('') + '</tr>').join('') + '</table>').join('');
      return blob('<!doctype html><meta charset="utf-8">' + tabelas, 'text/html');
    }
    const pdf = new jspdf.jsPDF({orientation:'landscape'});
    wb.SheetNames.forEach((n, i) => {
      if (i) pdf.addPage();
      pdf.text(n, 14, 12);
      pdf.autoTable({startY:16, body:linhas(n), styles:{fontSize:8}});
    });
    return pdf.output('blob');
  }
};
