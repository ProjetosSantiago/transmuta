# Transmuta

**Acesse o site:** https://projetossantiago.github.io/transmuta/index.html

Conversor de arquivos que roda no navegador. Os arquivos são processados no seu aparelho e não são enviados a um servidor.

## Formatos

| Página | Entrada | Saída |
|---|---|---|
| Planilhas | XLSX, XLS, ODS, CSV, JSON | XLSX, ODS, CSV, JSON, HTML, PDF |
| Texto | TXT, Markdown, HTML | TXT, Markdown, HTML, PDF, DOCX |
| Documentos | PDF, DOCX, ODT | PDF, DOCX, TXT, Markdown, HTML |
| Imagens | PNG, JPG, WEBP, GIF, BMP, SVG | PNG, JPG, WEBP, PDF |
| Áudio e vídeo | MP3, WAV, OGG, FLAC, M4A, AAC, MP4, MOV, WEBM | MP3, WAV (WEBM e MP4 para vídeos) |
| ROMs (uma página por console) | CHD, CUE + BIN, ISO, IMG, CSO, GZ, M3U, Z64, N64 e ROMs de NES, SNES, Mega Drive, Game Boy, GBA, DS, 3DS, Dreamcast, GameCube, Wii e Xbox | CHD, BIN + CUE (ZIP), ISO, CSO, ISO.GZ, Z64, N64, conforme o console |

A saída nunca repete o formato de entrada. Algumas opções dependem do navegador.

## Recursos

- Detecção do formato do arquivo, com opção de corrigir.
- Renomear o arquivo convertido.
- Escolher a pasta de destino (em navegadores compatíveis).
- Excluir o original depois de salvar o convertido (Chrome ou Edge no computador). A exclusão é definitiva.

## Como usar

Abra o `index.html` no navegador. É preciso internet, porque as bibliotecas são carregadas por CDN. Não há instalação nem build.

Para publicar no GitHub Pages: em **Settings > Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.

## Estrutura

```
index.html        menu
paginas/          uma página por tipo de arquivo
css/estilo.css    identidade visual
js/core/          funções comuns (baixar, renomear, excluir)
js/servicos/      detecção e conversão
js/ui/            interface de cada página
```

## Bibliotecas

As ROMs usam a fzstd (abrir zstd) e a @hpcc-js/wasm-zstd (compactar 3DS). As outras páginas usam SheetJS, jsPDF, jsPDF-AutoTable, docx, marked, DOMPurify, PDF.js, Mammoth, JSZip e lamejs. Cada uma tem sua própria licença.

## Limitações

- ROMs: só CHD versão 5, de CD ou DVD (sem GD-ROM); o ZIP vai até 4 GB.
- 3DS: a compactação exige ROM descriptografada. O app verifica isso em `.3ds`, `.cci`, `.cxi`, `.app`, `.cia` e nos arquivos dentro de pacotes, inclusive nos já compactados, mas não descriptografa.
- 3DS: os pacotes `.bcci`, `.bcxi` e `.bcia` (Azahar 2127.0 ou mais novo) podem ser compactados, descompactados ou extraídos para ZIP. Para criar um, anexe juntos o jogo e os `.cia` de atualização e DLC.
- Offline: publicado em um endereço https, o site pode ser instalado e guarda as bibliotecas externas na primeira visita com internet. Abrindo o `index.html` direto do disco não há modo offline, Worker nem cancelamento.
- Testes dos conversores de ROM: `npm test` (Node 22.15 ou mais novo e o comando `tar`).
- Documentos: o foco é o texto; layout, imagens e tabelas podem se perder.
- PDF escaneado não tem texto para extrair. `.doc` antigo não é aceito.
- No PDF gerado a partir de texto ou documentos, emojis e alfabetos não latinos saem como `?`.
- A conversão de vídeo é feita em tempo real e pode perder qualidade.

## Situação dos testes

Testados no Chromium: abertura das páginas em tela estreita e larga, imagens (PNG, JPG, WEBP), áudio para WAV, texto (TXT, Markdown, HTML, DOCX), entrada ODT, ROMs (CHD, ISO, CSO, GZ, BIN + CUE, M3U) e exclusão do original.

Ainda não testados: planilhas, saída em PDF, entrada em PDF e DOCX, saída em MP3, CHD criado pelo `chdman` e os arquivos gerados em emuladores.

## Novidades desta versão

- Página inicial em cartões, responsiva, com busca por nome ou extensão.
- Tema claro e escuro.
- Histórico local das últimas 50 conversões (só metadados), com opção de limpar.
- Imagens: pré-visualização, largura (altura proporcional), qualidade e comparação de tamanho.

Internet: as bibliotecas vêm de CDN. O modo offline só funciona depois que o navegador as guarda em cache.

Ainda não implementado: ferramentas de PDF (unir, dividir, girar, comprimir), ZIP de todo o lote, "converter todos", favoritos, central de arquivos, corte de mídia, abas de planilha além do que já existia, verificação de ROMs além do que já existia.

## Novo design

Menu lateral recolhível (gaveta no celular), painel inicial com ícones, favoritos e busca no cabeçalho; nas páginas de conversão, opções recolhíveis, tamanho e estado de cada arquivo.

Limitações: não há envio de arquivos pela página inicial nem área separada de resultados (o resultado aparece no cartão do próprio arquivo).
