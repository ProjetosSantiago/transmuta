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
| ROMs | CHD, CUE + BIN, ISO, IMG, CSO, GZ, M3U | CHD, BIN + CUE (ZIP), ISO, CSO, ISO.GZ, conforme o jogo |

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

As ROMs não usam bibliotecas externas. As outras páginas usam SheetJS, jsPDF, jsPDF-AutoTable, docx, marked, DOMPurify, PDF.js, Mammoth, JSZip e lamejs. Cada uma tem sua própria licença.

## Limitações

- ROMs: só CHD versão 5, de CD ou DVD (sem GD-ROM); o ZIP vai até 4 GB.
- Documentos: o foco é o texto; layout, imagens e tabelas podem se perder.
- PDF escaneado não tem texto para extrair. `.doc` antigo não é aceito.
- No PDF gerado a partir de texto ou documentos, emojis e alfabetos não latinos saem como `?`.
- A conversão de vídeo é feita em tempo real e pode perder qualidade.

## Situação dos testes

Testados no Chromium: abertura das páginas em tela estreita e larga, imagens (PNG, JPG, WEBP), áudio para WAV, texto (TXT, Markdown, HTML, DOCX), entrada ODT, ROMs (CHD, ISO, CSO, GZ, BIN + CUE, M3U) e exclusão do original.

Ainda não testados: planilhas, saída em PDF, entrada em PDF e DOCX, saída em MP3, CHD criado pelo `chdman` e os arquivos gerados em emuladores.
