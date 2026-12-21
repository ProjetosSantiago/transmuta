// Camada de serviço: áudio e vídeo com recursos do navegador
const tipoVideo = f => window.MediaRecorder && ['video/' + f + ';codecs=' + (f === 'mp4' ? 'avc1,mp4a' : 'vp8,opus'), 'video/' + f].find(t => MediaRecorder.isTypeSupported(t));
const Midia = {
  nomes: {mp3:'MP3', wav:'WAV', ogg:'OGG', flac:'FLAC', m4a:'M4A', aac:'AAC', mp4:'MP4 (vídeo)', mov:'MOV (vídeo)', webm:'WEBM (vídeo)'},
  entradas: ['mp3','wav','ogg','flac','m4a','aac','mp4','mov','webm'],
  saidas(de){
    if (!de) return [];
    const video = ['mp4','mov','webm'].includes(de) ? ['webm','mp4'].filter(tipoVideo) : [];
    return ['mp3','wav', ...video].filter(f => f !== de);
  },

  async detectar(arq){
    const b = new Uint8Array(await arq.slice(0,16).arrayBuffer());
    const t = new TextDecoder('latin1').decode(b);
    if (t.startsWith('RIFF')) return t.slice(8,12) === 'WAVE' ? 'wav' : '';
    if (t.startsWith('OggS')) return 'ogg';
    if (t.startsWith('fLaC')) return 'flac';
    if (t.slice(4,8) === 'ftyp') return t.slice(8,11) === 'M4A' ? 'm4a' : t.slice(8,10) === 'qt' ? 'mov' : 'mp4';
    if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'webm';
    if (t.startsWith('ID3')) return 'mp3';
    if (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0) return (b[1] & 0x06) ? 'mp3' : 'aac';
    return '';
  },

  ler: async arq => arq,

  async converter(arq, para){
    if (para === 'mp3' || para === 'wav') {
      const ctx = new OfflineAudioContext(2, 1, 44100);
      let audio;
      try { audio = await ctx.decodeAudioData(await arq.arrayBuffer()); }
      catch { throw new Error('o navegador não conseguiu ler o áudio (o arquivo pode não ter som)'); }
      const canais = Math.min(audio.numberOfChannels, 2);
      const pcm = [...Array(canais)].map((_, c) => {
        const f = audio.getChannelData(c), s = new Int16Array(f.length);
        for (let i = 0; i < f.length; i++) s[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
        return s;
      });
      return para === 'wav' ? Midia.wav(pcm, audio.sampleRate) : Midia.mp3(pcm, audio.sampleRate);
    }
    return Midia.video(arq, para);
  },

  mp3(pcm, taxa){
    const enc = new lamejs.Mp3Encoder(pcm.length, taxa, 192), partes = [];
    for (let i = 0; i < pcm[0].length; i += 1152) {
      const bloco = pcm.map(c => c.subarray(i, i + 1152));
      partes.push(new Uint8Array(enc.encodeBuffer(...bloco)));
    }
    partes.push(new Uint8Array(enc.flush()));
    return new Blob(partes, {type:'audio/mpeg'});
  },

  wav(pcm, taxa){
    const n = pcm.length, tam = pcm[0].length * n * 2, v = new DataView(new ArrayBuffer(44 + tam));
    const txt = (p, s) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
    txt(0,'RIFF'); v.setUint32(4, 36 + tam, true); txt(8,'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, n, true);
    v.setUint32(24, taxa, true); v.setUint32(28, taxa * n * 2, true);
    v.setUint16(32, n * 2, true); v.setUint16(34, 16, true); txt(36,'data'); v.setUint32(40, tam, true);
    let p = 44;
    for (let i = 0; i < pcm[0].length; i++) for (const c of pcm) { v.setInt16(p, c[i], true); p += 2; }
    return new Blob([v], {type:'audio/wav'});
  },

  // Regrava o vídeo em tempo real
  async video(arq, para){
    const ctx = new AudioContext();
    const v = document.createElement('video');
    v.src = URL.createObjectURL(arq); v.playsInline = true;
    let timer;
    try {
      await new Promise((ok, erro) => { v.onloadeddata = ok; v.onerror = () => erro(new Error('o navegador não abre este vídeo')); });
      if (!v.videoWidth) throw new Error('o arquivo não tem imagem de vídeo');
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = v.videoWidth; c.height = v.videoHeight;
      const saida = ctx.createMediaStreamDestination();
      ctx.createMediaElementSource(v).connect(saida);
      await ctx.resume();
      const fluxo = new MediaStream([...c.captureStream(30).getTracks(), ...saida.stream.getTracks()]);
      const rec = new MediaRecorder(fluxo, {mimeType:tipoVideo(para)}), partes = [];
      rec.ondataavailable = e => partes.push(e.data);
      const fim = new Promise((ok, erro) => { rec.onstop = ok; rec.onerror = () => erro(new Error('a gravação falhou')); });
      v.onended = () => rec.stop();
      await v.play();
      rec.start(1000);
      timer = setInterval(() => g.drawImage(v, 0, 0), 33);
      await fim;
      return new Blob(partes, {type:'video/' + para});
    } finally {
      clearInterval(timer); v.pause(); URL.revokeObjectURL(v.src); ctx.close();
    }
  }
};
