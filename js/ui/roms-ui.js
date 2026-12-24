// Camada de interface da página de ROMs
const lista = document.querySelector('#lista');
const con = Consoles.achar(new URLSearchParams(location.search).get('console'));
if (con) {
  document.title = con.nome + ' · Transmuta';
  document.querySelector('.titulo div').textContent = 'ROMs de ' + con.nome;
  document.querySelector('.dica').textContent = 'Aceita ' + Consoles.extensoes(con) + '. Emuladores: ' + con.emuladores + '.' + (con.entradas.includes('cue') ? ' Anexe juntos os arquivos do mesmo jogo.' : '');
} else {
  document.body.classList.add('escolha');
  document.querySelector('.hamburguer').open = true;
}
const el = (tag, texto) => Object.assign(document.createElement(tag), {textContent: texto || ''});
let anexados = [], fila = Promise.resolve();

function adicionar(arquivos){
  const novos = [...arquivos];
  fila = fila.then(async () => {
    anexados = [...anexados.filter(a => !novos.some(n => n.name === a.name)), ...novos];
    const jogos = await Roms.agrupar(anexados);
    lista.replaceChildren();
    for (const j of jogos) await cartao(j);
    await cartaoPacote();
  }).catch(e => alert('Não foi possível ler os arquivos: ' + e.message));
}

async function cartao(j){
  const li = el('li'), nome = el('div', j.nome), linha = el('div'), msg = el('small');
  nome.className = 'nome'; linha.className = 'linha';
  const rem = el('button','Remover');
  rem.onclick = () => { anexados = anexados.filter(a => a !== j.arquivo && !j.extras.includes(a)); li.remove(); fila = fila.then(cartaoPacote).catch(e => alert('Não foi possível atualizar o pacote: ' + e.message)); };
  document.querySelector('.estado').textContent = 'Analisando ' + j.nome + '… jogos grandes demoram.';
  const {lista:ops, aviso, nota} = await Roms.opcoes(j, con).catch(e => ({aviso:'Não foi possível ler: ' + e.message}));
  if (ops) {
    const para = el('select'), btn = el('button','Converter e baixar');
    para.setAttribute('aria-label','Converter para');
    Object.entries(ops).forEach(([v, t]) => para.add(new Option(t, v)));
    btn.onclick = async () => {
      if (!await Tarefa.confirmado(btn, msg, [j.arquivo, ...j.extras].reduce((s, f) => s + f.size, 0))) return;
      btn.disabled = true;
      msg.textContent = 'Convertendo… deixe esta aba aberta. Jogos grandes demoram.';
      try {
        // valores como "bcci:z" trazem a extensão antes dos dois-pontos
        const tipo = para.value.split(':')[0];
        const empacota = ['bincue','zip','gdi'].includes(tipo);
        const fim = {bincue:'.zip', gdi:'.zip', zip:'.zip', chd:'.chd', iso:'.iso', cso:'.cso', gz:'.iso.gz', z64:'.z64', n64:'.n64'}[tipo] || '.' + tipo;
        const padrao = j.base + fim === j.nome ? j.base + ' (convertido)' + fim : j.base + fim;
        const base = Renomear.nome(li, padrao).slice(0, -fim.length);
        msg.textContent = await Excluir.salvar(j.arquivo, padrao, () => Tarefa.rodar(li, 'converter', [j, para.value, base, con, empacota], [j.arquivo, ...j.extras].reduce((s, f) => s + f.size, 0)), li, j.extras);
      } catch (e) { msg.textContent = e.name === 'AbortError' ? 'Salvamento cancelado.' : 'Falha na conversão: ' + e.message; }
      btn.disabled = false;
    };
    linha.append('Para', para, btn);
    msg.textContent = nota ? nota : j.extras.length ? 'Arquivos do jogo: ' + [j.nome, ...j.extras.map(f => f.name)].join(', ') : 'Pronto para converter.';
  } else msg.textContent = aviso;
  linha.append(rem);
  li.append(nome, linha, msg); lista.append(li);
}

// 3DS: junta jogo, atualização e DLC anexados em um pacote do Azahar
async function cartaoPacote(){
  if (con?.id !== '3ds') return;
  const itens = await Outros.candidatos(anexados);
  lista.querySelector('.pacote')?.remove();
  if (itens.length < 2) return;
  const li = el('li'), nome = el('div', 'Pacote 3DS'), linha = el('div'), msg = el('small');
  li.className = 'pacote'; nome.className = 'nome'; linha.className = 'linha';
  const caixa = (texto, marcada, travada) => {
    const rotulo = el('label'), c = Object.assign(el('input'), {type:'checkbox', checked:marcada, disabled:travada});
    rotulo.style.display = 'block'; rotulo.append(c, ' ' + texto);
    return {rotulo, c};
  };
  // começa marcando o primeiro jogo principal e todos os .cia utilizáveis
  const primeiro = itens.find(i => i.principal && !i.motivo);
  const caixas = itens.map(i => caixa(i.nome + (i.motivo ? ': ' + i.motivo : i.principal ? ' (jogo)' : ' (.cia)'), !i.motivo && (!i.principal || i === primeiro), !!i.motivo));
  const compactar = caixa('Compactar as ROMs do pacote', true), btn = el('button','Criar pacote');
  btn.onclick = async () => {
    const escolhidos = itens.filter((_, n) => caixas[n].c.checked);
    if (escolhidos.length < 2) return void (msg.textContent = 'Marque pelo menos dois arquivos.');
    const jogos = escolhidos.filter(i => i.principal);
    if (jogos.length > 1) return void (msg.textContent = 'Marque só um jogo principal.');
    const tamanho = escolhidos.reduce((s, i) => s + i.blob.size, 0);
    if (!await Tarefa.confirmado(btn, msg, tamanho)) return;
    btn.disabled = true;
    msg.textContent = 'Criando o pacote… deixe esta aba aberta. Jogos grandes demoram.';
    try {
      const ext = !jogos.length ? 'bcia' : jogos[0].m === 'NCSD' ? 'bcci' : 'bcxi';
      const padrao = Util.semExtensao((jogos[0] || escolhidos[0]).nome) + '.' + ext;
      const [primeiroArq, ...resto] = escolhidos.map(i => i.blob);
      msg.textContent = await Excluir.salvar(primeiroArq, padrao, () => Tarefa.rodar(li, 'pacote', [escolhidos, compactar.c.checked], tamanho), li, resto);
    } catch (e) { msg.textContent = e.name === 'AbortError' ? 'Salvamento cancelado.' : 'Falha ao criar o pacote: ' + e.message; }
    btn.disabled = false;
  };
  // o campo "Renomear" começa com o nome do jogo, não com o título do cartão
  const sugerido = Util.semExtensao((primeiro || itens[0]).nome);
  setTimeout(() => { const campo = li.querySelector('.novo-nome'); if (campo) campo.value = sugerido; });
  linha.append(btn);
  msg.textContent = 'Confira se a atualização e o DLC são do mesmo jogo: o app não verifica isso.';
  li.append(nome, ...caixas.map(x => x.rotulo), compactar.rotulo, linha, msg);
  lista.append(li);
}

const entrada = document.querySelector('#entrada'), drop = document.querySelector('#drop');
entrada.onchange = () => { adicionar(entrada.files); entrada.value = ''; };
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); adicionar(e.dataTransfer.files); };
