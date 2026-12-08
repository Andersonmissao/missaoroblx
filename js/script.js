(function () {
  "use strict";

  document.documentElement.classList.add("has-js");

  var PASSO_PERFIL = 1;
  var PASSO_TIKTOK = 2;
  var refrescar_nav = function () {};
  var visitou_tiktok = false;
  var tiktok_restante = 0;
  var tiktok_relogio = null;
  var perfil = null;
  var perfil_confirmado = false;
  var buscando_perfil = false;
  var consulta_perfil = 0;
  var busca_perfil_timer = null;
  var consulta_perfil_controller = null;
  var enviando_pedido = false;
  var confirmacao_falhou = false;
  var pedido_id = null;
  var registrando_pedido = false;
  var ir_para_etapa = function () {};
  var aplicar_link_missao = function () {};
  var aplicar_link_missao_ios = function () {};
  var estado_site_em_andamento = false;
  var ultima_consulta_estado_site = 0;
  var carregar_previa_tiktok = function () {};
  var narrar_confirmacao_final = function () {};

  var audio_narracao_atual = null;
  var audios_narracao = {};

  function preparar_audios_narracao() {
    if (!window.Audio) return;
    for (var carta = 1; carta <= 3; carta++) {
      for (var indice = 0; indice < 4; indice++) {
        var caminho = "/audio/narracao/passo-" + carta + "-" + (indice + 1) + ".mp3";
        var audio = new Audio();
        audio.preload = "auto";
        audio.src = caminho;
        audios_narracao[caminho] = audio;
      }
    }
  }

  preparar_audios_narracao();

  function atualizar_sessao_midia(estado, titulo) {
    if (!navigator.mediaSession) return;
    try {
      if (titulo && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: titulo,
          artist: "Missão Robux",
          album: "Passo a passo TikTok Lite"
        });
      }
      navigator.mediaSession.playbackState = estado;
    } catch (erro) {
      // A sessão de mídia é opcional e varia entre navegadores.
    }
  }

  function configurar_controles_sessao_midia() {
    if (!navigator.mediaSession || typeof navigator.mediaSession.setActionHandler !== "function") return;
    try {
      navigator.mediaSession.setActionHandler("play", function () {
        if (audio_narracao_atual) {
          var retomada = audio_narracao_atual.play();
          if (retomada && typeof retomada.catch === "function") retomada.catch(function () {});
        } else if (window.speechSynthesis && window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        atualizar_sessao_midia("playing", "Narração do passo a passo");
      });
      navigator.mediaSession.setActionHandler("pause", function () {
        if (audio_narracao_atual) audio_narracao_atual.pause();
        if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.pause();
        atualizar_sessao_midia("paused", "Narração do passo a passo");
      });
    } catch (erro) {
      // Alguns navegadores não oferecem todos os controles de mídia.
    }
  }

  configurar_controles_sessao_midia();

  function parar_audio_narracao() {
    if (!audio_narracao_atual) return;
    var audio = audio_narracao_atual;
    audio_narracao_atual = null;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.currentTime = 0;
    atualizar_sessao_midia("none");
  }

  function narrar_etapa_tiktok(texto, ao_terminar, carta, indice) {
    var caminho_audio = carta && indice !== undefined
      ? "/audio/narracao/passo-" + carta + "-" + (indice + 1) + ".mp3"
      : null;

    if (caminho_audio && window.Audio) {
      parar_audio_narracao();
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      var audio = audios_narracao[caminho_audio] || new Audio(caminho_audio);
      audio.preload = "auto";
      audio.currentTime = 0;
      var finalizado = false;
      audio_narracao_atual = audio;
      atualizar_sessao_midia("playing", "Narração do passo " + carta);

      function fallback_para_voz_do_dispositivo() {
        if (finalizado) return;
        finalizado = true;
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        if (audio_narracao_atual === audio) audio_narracao_atual = null;
        atualizar_sessao_midia("none");
        narrar_com_sintese(texto, ao_terminar);
      }

      audio.onended = function () {
        if (finalizado) return;
        finalizado = true;
        audio.onended = null;
        audio.onerror = null;
        if (audio_narracao_atual === audio) audio_narracao_atual = null;
        atualizar_sessao_midia("none");
        ao_terminar();
      };
      audio.onerror = fallback_para_voz_do_dispositivo;
      try {
        var reproducao = audio.play();
        if (reproducao && typeof reproducao.catch === "function")
          reproducao.catch(fallback_para_voz_do_dispositivo);
      } catch (erro) {
        fallback_para_voz_do_dispositivo();
      }
      return;
    }

    narrar_com_sintese(texto, ao_terminar);
  }

  function narrar_com_sintese(texto, ao_terminar) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      ao_terminar();
      return;
    }

    var fala = new SpeechSynthesisUtterance(texto);
    fala.lang = "pt-BR";
    fala.rate = 1;

    var vozes = window.speechSynthesis.getVoices();
    var voz = null;
    for (var i = 0; i < vozes.length; i++) {
      if (/^pt-BR$/i.test(vozes[i].lang)) {
        voz = vozes[i];
        break;
      }
    }
    if (!voz) {
      for (var j = 0; j < vozes.length; j++) {
        if (/^pt(?:-|$)/i.test(vozes[j].lang)) {
          voz = vozes[j];
          break;
        }
      }
    }
    if (voz) fala.voice = voz;

    var terminou = false;
    function finalizar_fala() {
      if (terminou) return;
      terminou = true;
      ao_terminar();
    }
    fala.onstart = function () { atualizar_sessao_midia("playing", "Narração do passo a passo"); };
    fala.onend = function () {
      atualizar_sessao_midia("none");
      finalizar_fala();
    };
    fala.onerror = function () {
      atualizar_sessao_midia("none");
      finalizar_fala();
    };

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(fala);
    } catch (erro) {
      // A etapa continua utilizável mesmo se o dispositivo não conseguir falar.
      finalizar_fala();
    }
  }

  function enviar_pedido() {
    if (enviando_pedido) return;
    if (!pedido_id || !visitou_tiktok || tiktok_restante > 0) return;
    enviando_pedido = true;
    var status = document.getElementById("tiktok-espera-texto");
    if (status) status.textContent = "Finalizando confirmação...";
    refrescar_nav();
    fetch("/api/pedidos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pedido_id: pedido_id, nick_roblox: perfil.name })
    }).then(function (resposta) {
      return resposta.json().catch(function () { return {}; }).then(function (payload) {
        if (!resposta.ok) throw new Error(payload.error || "Não foi possível confirmar a missão.");
        return payload;
      });
    }).then(function () {
      confirmacao_falhou = false;
      if (status) status.textContent = "Sua participação foi registrada.";
      refrescar_nav();
    }).catch(function (erro) {
      enviando_pedido = false;
      confirmacao_falhou = true;
      var navegacao = document.querySelector(".wizard__nav");
      if (navegacao) navegacao.hidden = false;
      if (status) status.textContent = "Não foi possível confirmar a missão: " + erro.message + ". Tente novamente.";
      refrescar_nav();
    });
  }

  function ativar_revelacao() {
    var alvos = document.querySelectorAll(".reveal");
    var sem_animacao =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!("IntersectionObserver" in window) || sem_animacao) {
      for (var i = 0; i < alvos.length; i++) alvos[i].classList.add("is-visible");
      return;
    }

    var observador = new IntersectionObserver(
      function (entradas) {
        entradas.forEach(function (entrada, indice) {
          if (!entrada.isIntersecting) return;
          var atraso = Math.min(indice, 5) * 70;
          setTimeout(function () {
            entrada.target.classList.add("is-visible");
          }, atraso);
          observador.unobserve(entrada.target);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.1 }
    );

    for (var j = 0; j < alvos.length; j++) observador.observe(alvos[j]);
  }

  function perfil_valido() {
    return !!perfil && !!perfil.name;
  }

  function etapa_bloqueada(atual) {
    if (atual === PASSO_PERFIL && !perfil_valido()) return "Envie seu nick";
    if (atual === PASSO_PERFIL && !perfil_confirmado) return "Envie seu nick";
    if (atual === PASSO_TIKTOK && !visitou_tiktok) return "Abra o TikTok Lite";
    if (atual === PASSO_TIKTOK && registrando_pedido) return "Registrando pedido";
    if (atual === PASSO_TIKTOK && !pedido_id) return "Abra o TikTok Lite";
    if (atual === PASSO_TIKTOK && tiktok_restante > 0) return "Aguarde " + tiktok_restante + "s";
    if (atual === PASSO_TIKTOK && enviando_pedido) return "Confirmando missão";
    return "";
  }

  function registrar_pedido() {
    if (pedido_id || registrando_pedido || !perfil_valido()) return Promise.resolve();
    registrando_pedido = true;
    refrescar_nav();
    return fetch("/api/pedidos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nick_roblox: perfil.name, quantidade_robux: 30000, informacoes: "Missão do TikTok Lite iniciada" }) }).then(function (resposta) {
      return resposta.json().catch(function () { return {}; }).then(function (payload) {
        if (!resposta.ok || !payload.pedido || !payload.pedido.id) throw new Error(payload.error || "Não foi possível iniciar o pedido.");
        pedido_id = payload.pedido.id;
      });
    }).finally(function () {
      registrando_pedido = false;
      refrescar_nav();
    });
  }

  function iniciar_wizard() {
    var wizard = document.getElementById("wizard");
    if (!wizard) return;

    var etapas = wizard.querySelectorAll(".etapa");
    var trilha = document.querySelectorAll(".wizard__trilha li");
    var navegacao = wizard.querySelector(".wizard__nav");
    var voltar = document.getElementById("wizard-voltar");
    var seguir = document.getElementById("wizard-seguir");
    var botao_confirmar_perfil = document.getElementById("perfil-confirmar");
    var cta = document.getElementById("wizard-cta");
    var formulario_comentario = document.getElementById("comentario-final-form");
    var formulario_comentario_ios = document.getElementById("ios-comentario-final-form");
    var aviso_missao_alternativa = document.getElementById("missao-alternativa");
    var audio_missao_alternativa = document.getElementById("missao-alternativa-audio");
    var status_audio_missao_alternativa = document.getElementById("missao-alternativa-audio-status");
    var progresso_audio_missao_alternativa = document.querySelectorAll("#missao-alternativa-progresso span");
    var botao_repetir_missao_alternativa = document.getElementById("missao-alternativa-repetir");
    var botao_missao_2 = document.getElementById("missao-alternativa-missao-2");
    var botao_continuar_missao = document.getElementById("missao-alternativa-continuar");
    var total = etapas.length;
    if (!total || !voltar || !seguir) return;

    var atual = PASSO_PERFIL;
    var etapa_tiktok_narrada = false;
    var missao_ios_forcada = false;
    var narracao_id = 0;
    var transicao_id = 0;
    var passo_tiktok_1 = document.getElementById("tiktok-passo-1");
    var passo_tiktok_2 = document.getElementById("tiktok-passo-2");
    var passo_tiktok_3 = document.getElementById("tiktok-passo-3");
    var imagem_confirmacao = document.getElementById("confirmacao-exemplo");
    var falas_passo_1 = [
      "Oi! Agora vou te explicar tudo antes de você sair do site.",
      "Primeiro, instale o TikTok Lite pela Play Store e espere terminar. Pule esta etapa se você já tiver o aplicativo.",
      "Depois, abra o TikTok Lite e faça loguin com sua conta.",
      "Feche o aplicativo e volte aqui para a próxima etapa."
    ];
    var falas_passo_2 = [
      "Agora é a hora da missão.",
      "Toque no botão vermelho em entrar, onde o dedinho está apontando.",
      "Lá dentro, toque em Entre agora e espere o aplicativo abrir sozinho.",
      "Quando o aplicativo carregar, não mexa, aguarde aparecer a mensagem Você ajudou."
    ];
    var falas_confirmacao = [
      "\u00D3timo, voc\u00EA abriu o link!",
      "Fique no TikTok Lite por alguns segundos at\u00E9 aparecer a mensagem (Voc\u00EA ajudou).",
      "Sua participa\u00E7\u00E3o foi registrada. Certifique-se de que esta tela apareceu para voc\u00EA no Tiktok Lite.",
      "Se sim! Deixe um comentario e depois clique em finalizar enquanto conferimos tudo antes de enviar seus robux."
    ];
    var texto_narracao = {
      1: document.getElementById("narracao-texto-1"),
      2: document.getElementById("narracao-texto-2"),
      3: document.getElementById("narracao-texto-3")
    };
    var status_narracao = {
      1: document.getElementById("narracao-status-1"),
      2: document.getElementById("narracao-status-2"),
      3: document.getElementById("narracao-status-3")
    };
    var segmentos_narracao = {
      1: document.querySelectorAll("#narracao-progresso-1 span"),
      2: document.querySelectorAll("#narracao-progresso-2 span"),
      3: document.querySelectorAll("#narracao-progresso-3 span")
    };
    var botoes_mudo = [document.getElementById("voz-mudo-1"), document.getElementById("voz-mudo-2")];
    var botoes_repetir = [document.getElementById("voz-repetir-1"), document.getElementById("voz-repetir-2"), document.getElementById("voz-repetir-3")];
    var botao_pular = document.getElementById("tiktok-pular");
    var voz_mutada = false;
    var narracao_tocando = false;
    var narracao_pendente = false;
    var texto_fala_atual = null;
    var callback_fala_atual = null;
    var carta_fala_atual = 1;
    var carta_fala_pendente = 1;
    var textos_por_card = { 1: falas_passo_1[0], 2: falas_passo_2[0], 3: falas_confirmacao[0] };
    var callbacks_por_card = { 1: null, 2: null, 3: null };
    var indice_por_card = { 1: 0, 2: 0, 3: 0 };
    var card_concluido = { 1: false, 2: false, 3: false };
    var confirmacao_final_disparada = false;
    var comentario_final_enviado = false;

    function usando_missao_ios() {
      return missao_ios_forcada || document.documentElement.getAttribute("data-device-os") === "ios";
    }

    function verificar_repeticao_android(nick) {
      return fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nick_roblox: nick, verificar_repeticao_android: true })
      }).then(function (resposta) {
        return resposta.json().catch(function () { return {}; }).then(function (payload) {
          if (!resposta.ok) throw new Error(payload.error || "Não foi possível verificar o histórico do nick.");
          if (typeof payload.missao_2_sugerida !== "boolean") throw new Error("A resposta de verificação do nick é inválida.");
          return payload.missao_2_sugerida;
        });
      });
    }

    function reproduzir_audio_missao_alternativa() {
      if (!audio_missao_alternativa) return;
      audio_missao_alternativa.currentTime = 0;
      for (var i = 0; i < progresso_audio_missao_alternativa.length; i++) {
        progresso_audio_missao_alternativa[i].classList.remove("is-concluida", "is-falando");
      }
      if (progresso_audio_missao_alternativa[0]) progresso_audio_missao_alternativa[0].classList.add("is-falando");
      if (status_audio_missao_alternativa) status_audio_missao_alternativa.textContent = "Narração tocando...";
      var reproducao = audio_missao_alternativa.play();
      if (reproducao && typeof reproducao.catch === "function") {
        reproducao.catch(function () {
          if (status_audio_missao_alternativa) status_audio_missao_alternativa.textContent = "Toque no ícone de repetir para ouvir a narração.";
          if (progresso_audio_missao_alternativa[0]) progresso_audio_missao_alternativa[0].classList.remove("is-falando");
        });
      }
    }

    function mostrar_aviso_missao_alternativa() {
      if (!aviso_missao_alternativa) throw new Error("O aviso de missão alternativa não está disponível.");
      aviso_missao_alternativa.hidden = false;
      wizard.classList.add("wizard--missao-alternativa");
      reproduzir_audio_missao_alternativa();
    }

    function ocultar_aviso_missao_alternativa() {
      if (aviso_missao_alternativa) aviso_missao_alternativa.hidden = true;
      wizard.classList.remove("wizard--missao-alternativa");
      if (audio_missao_alternativa) {
        audio_missao_alternativa.pause();
        audio_missao_alternativa.currentTime = 0;
      }
      for (var i = 0; i < progresso_audio_missao_alternativa.length; i++) {
        progresso_audio_missao_alternativa[i].classList.remove("is-concluida", "is-falando");
      }
    }

    if (audio_missao_alternativa) {
      audio_missao_alternativa.addEventListener("ended", function () {
        if (status_audio_missao_alternativa) status_audio_missao_alternativa.textContent = "Narração concluída";
        if (progresso_audio_missao_alternativa[0]) {
          progresso_audio_missao_alternativa[0].classList.remove("is-falando");
          progresso_audio_missao_alternativa[0].classList.add("is-concluida");
        }
      });
      audio_missao_alternativa.addEventListener("error", function () {
        if (status_audio_missao_alternativa) status_audio_missao_alternativa.textContent = "Não foi possível carregar a narração.";
        if (progresso_audio_missao_alternativa[0]) progresso_audio_missao_alternativa[0].classList.remove("is-falando");
      });
    }

    if (botao_repetir_missao_alternativa) botao_repetir_missao_alternativa.addEventListener("click", reproduzir_audio_missao_alternativa);

    if (botao_continuar_missao) botao_continuar_missao.addEventListener("click", function () {
      ocultar_aviso_missao_alternativa();
      ir_para_etapa(PASSO_TIKTOK);
    });

    if (botao_missao_2) botao_missao_2.addEventListener("click", function () {
      ocultar_aviso_missao_alternativa();
      missao_ios_forcada = true;
      ir_para_etapa(PASSO_TIKTOK);
    });

    if (botao_confirmar_perfil) botao_confirmar_perfil.addEventListener("click", function () {
      if (!perfil_valido() || botao_confirmar_perfil.disabled) return;
      perfil_confirmado = true;
      var status_perfil = document.getElementById("perfil-status");
      if (status_perfil) status_perfil.textContent = "";
      refrescar_nav();
      if (document.documentElement.getAttribute("data-device-os") !== "android") {
        ir_para_etapa(PASSO_TIKTOK);
        return;
      }

      var nick_confirmado = perfil.name;
      botao_confirmar_perfil.disabled = true;
      verificar_repeticao_android(nick_confirmado).then(function (sugerir_missao_2) {
        if (!perfil_confirmado || !perfil || perfil.name !== nick_confirmado) return;
        if (sugerir_missao_2) mostrar_aviso_missao_alternativa();
        else ir_para_etapa(PASSO_TIKTOK);
      }).catch(function (error) {
        if (!perfil_confirmado || !perfil || perfil.name !== nick_confirmado) return;
        console.error("Falha ao verificar repetição do nick", error);
        if (status_perfil) status_perfil.textContent = "Não foi possível verificar as tentativas anteriores. Tente novamente.";
      }).finally(function () {
        botao_confirmar_perfil.disabled = false;
      });
    });

    function ajustar_fonte_narracao(elemento) {
      if (!elemento || elemento.closest("[hidden]")) return;
      elemento.style.fontSize = "";
      var tamanho = parseFloat(window.getComputedStyle(elemento).fontSize);
      var minimo = 9;
      while (elemento.scrollHeight > elemento.clientHeight + 1 && tamanho > minimo) {
        tamanho = Math.max(minimo, tamanho - 0.5);
        elemento.style.fontSize = tamanho + "px";
      }
    }

    window.addEventListener("resize", function () {
      for (var i = 1; i <= 3; i++) ajustar_fonte_narracao(texto_narracao[i]);
    });

    function destacar_card_narrado(carta) {
      for (var i = 1; i <= 3; i++) {
        var card = document.getElementById("tiktok-passo-" + i);
        if (card) card.classList.toggle("is-em-foco", i === carta);
      }
    }

    function marcar_linha_narrada(carta, indice) {
      destacar_card_narrado(carta);
      indice_por_card[carta] = indice;
      card_concluido[carta] = false;
      var falas = carta === 1 ? falas_passo_1 : carta === 2 ? falas_passo_2 : falas_confirmacao;
      var texto = falas[indice];
      textos_por_card[carta] = texto;
      if (texto_narracao[carta]) texto_narracao[carta].textContent = texto;
      if (carta === 3 && indice === falas_confirmacao.length - 1 && !comentario_final_enviado && formulario_comentario)
        formulario_comentario.hidden = false;
      ajustar_fonte_narracao(texto_narracao[carta]);
      if (status_narracao[carta]) status_narracao[carta].textContent = "A voz está explicando...";
      for (var i = 0; i < segmentos_narracao[carta].length; i++) {
        segmentos_narracao[carta][i].classList.toggle("is-concluida", i < indice);
        segmentos_narracao[carta][i].classList.toggle("is-falando", i === indice);
      }
    }

    function concluir_passo_1() {
      for (var i = 0; i < segmentos_narracao[1].length; i++) {
        segmentos_narracao[1][i].classList.add("is-concluida");
        segmentos_narracao[1][i].classList.remove("is-falando");
      }
      if (status_narracao[1]) status_narracao[1].textContent = "Narração concluída";
      callbacks_por_card[1] = null;
      card_concluido[1] = true;
    }

    function concluir_narracao() {
      for (var i = 0; i < segmentos_narracao[2].length; i++) {
        segmentos_narracao[2][i].classList.add("is-concluida");
        segmentos_narracao[2][i].classList.remove("is-falando");
      }
      if (status_narracao[2]) status_narracao[2].textContent = "Narração concluída";
      narracao_tocando = false;
      narracao_pendente = false;
      callback_fala_atual = null;
      callbacks_por_card[2] = null;
      card_concluido[2] = true;
    }

    function concluir_confirmacao() {
      for (var i = 0; i < segmentos_narracao[3].length; i++) {
        segmentos_narracao[3][i].classList.add("is-concluida");
        segmentos_narracao[3][i].classList.remove("is-falando");
      }
      if (status_narracao[3]) status_narracao[3].textContent = "Narração concluída";
      narracao_tocando = false;
      narracao_pendente = false;
      callback_fala_atual = null;
      callbacks_por_card[3] = null;
      card_concluido[3] = true;
    }

    function concluir_falas_iniciais_confirmacao() {
      for (var i = 0; i < 2; i++) {
        segmentos_narracao[3][i].classList.add("is-concluida");
        segmentos_narracao[3][i].classList.remove("is-falando");
      }
      if (status_narracao[3]) status_narracao[3].textContent = "Aguardando confirmação...";
      narracao_tocando = false;
      narracao_pendente = false;
      callback_fala_atual = null;
      callbacks_por_card[3] = null;
      card_concluido[3] = false;
    }

    narrar_confirmacao_final = function () {
      if (atual !== PASSO_TIKTOK || !passo_tiktok_3 || tiktok_restante > 0 || confirmacao_final_disparada) return;
      confirmacao_final_disparada = true;
      if (imagem_confirmacao) imagem_confirmacao.hidden = false;
      animar_entrada_passo(imagem_confirmacao);
      narrar_etapas_confirmacao(2, concluir_confirmacao);
    };

    function limpar_linha_narrada(carta, status) {
      for (var i = 0; i < segmentos_narracao[carta].length; i++) {
        segmentos_narracao[carta][i].classList.remove("is-concluida", "is-falando");
      }
      var falas = carta === 1 ? falas_passo_1 : carta === 2 ? falas_passo_2 : falas_confirmacao;
      var texto_inicial = falas[0];
      textos_por_card[carta] = texto_inicial;
      callbacks_por_card[carta] = null;
      card_concluido[carta] = false;
      indice_por_card[carta] = 0;
      if (texto_narracao[carta]) texto_narracao[carta].textContent = texto_inicial;
      if (status_narracao[carta]) status_narracao[carta].textContent = status || "A voz está explicando...";
    }

    function pausar_narracao(carta, status) {
      for (var i = 0; i < segmentos_narracao[carta].length; i++)
        segmentos_narracao[carta][i].classList.remove("is-falando");
      if (status_narracao[carta]) status_narracao[carta].textContent = status;
    }

    function atualizar_controles_voz() {
      for (var i = 0; i < botoes_mudo.length; i++) {
        var botao = botoes_mudo[i];
        if (!botao) continue;
        var icone_som = botao.querySelector(".voz-icone-som");
        var icone_mudo = botao.querySelector(".voz-icone-mudo");
        botao.classList.toggle("is-muted", voz_mutada);
        botao.setAttribute("aria-pressed", voz_mutada ? "true" : "false");
        botao.setAttribute("aria-label", voz_mutada ? "Ativar narração" : "Silenciar narração");
        botao.title = voz_mutada ? "Ativar narração" : "Silenciar narração";
        if (icone_som) icone_som.hidden = voz_mutada;
        if (icone_mudo) icone_mudo.hidden = !voz_mutada;
      }
      for (var j = 0; j < botoes_repetir.length; j++)
        if (botoes_repetir[j]) botoes_repetir[j].disabled = voz_mutada;
    }

    function mostrar_passo_tiktok_2() {
      if (atual !== PASSO_TIKTOK) return;
      var revelar_passo = passo_tiktok_2 && passo_tiktok_2.hidden;
      var revelar_preview = cta && cta.hidden;
      if (passo_tiktok_2) passo_tiktok_2.hidden = false;
      if (cta) cta.hidden = false;
      if (botao_pular) botao_pular.hidden = true;

      if (revelar_passo) animar_entrada_passo(passo_tiktok_2);
      if (revelar_preview) animar_entrada_passo(cta);
    }

    function mostrar_confirmacao_missao() {
      if (atual !== PASSO_TIKTOK || !passo_tiktok_3) return;
      passo_tiktok_3.hidden = false;
      if (cta) cta.hidden = true;
      confirmacao_final_disparada = false;
      animar_entrada_passo(passo_tiktok_3);
      limpar_linha_narrada(3, "A voz está explicando...");
      narrar_etapas_confirmacao(0, concluir_falas_iniciais_confirmacao, 2);
    }

    function transicionar_para_passo_tiktok_2(narrar_depois) {
      var id_transicao = ++transicao_id;
      if (botao_pular) botao_pular.hidden = true;

      window.setTimeout(function () {
        if (atual !== PASSO_TIKTOK || id_transicao !== transicao_id) return;
        mostrar_passo_tiktok_2();
        if (!narrar_depois) return;

        narrar_etapas_passo_2(0, concluir_narracao);
      }, 350);
    }

    function animar_entrada_passo(elemento) {
      if (!elemento) return;
      elemento.classList.remove("tiktok-passo-entra-esquerda");
      void elemento.offsetWidth;
      elemento.classList.add("tiktok-passo-entra-esquerda");
    }

    function tocar_narracao(texto, ao_terminar, carta) {
      carta = carta || carta_fala_atual;
      var carta_anterior = carta_fala_atual;
      texto_fala_atual = texto;
      callback_fala_atual = ao_terminar;
      carta_fala_atual = carta;
      textos_por_card[carta] = texto;
      callbacks_por_card[carta] = ao_terminar;
      if (voz_mutada) {
        narracao_pendente = true;
        narracao_tocando = false;
        carta_fala_pendente = carta;
        if (status_narracao[carta]) status_narracao[carta].textContent = "Narração silenciada";
        return;
      }

      if (narracao_tocando && carta_anterior !== carta)
        pausar_narracao(carta_anterior, "Narração pausada");
      var id_narracao_atual = ++narracao_id;
      narracao_pendente = false;
      narracao_tocando = true;
      narrar_etapa_tiktok(texto, function () {
        if (atual !== PASSO_TIKTOK || id_narracao_atual !== narracao_id) return;
        narracao_tocando = false;
        ao_terminar();
      }, carta, indice_por_card[carta]);
    }

    function narrar_etapas_passo_1(indice, ao_terminar) {
      if (indice >= falas_passo_1.length) {
        concluir_passo_1();
        ao_terminar();
        return;
      }

      marcar_linha_narrada(1, indice);
      tocar_narracao(falas_passo_1[indice], function () {
        if (indice === falas_passo_1.length - 1) {
          concluir_passo_1();
          ao_terminar();
          return;
        }

        narrar_etapas_passo_1(indice + 1, ao_terminar);
      }, 1);
    }

    function narrar_etapas_passo_2(indice, ao_terminar) {
      if (indice >= falas_passo_2.length) {
        ao_terminar();
        return;
      }

      marcar_linha_narrada(2, indice);
      tocar_narracao(falas_passo_2[indice], function () {
        if (indice === falas_passo_2.length - 1) {
          ao_terminar();
          return;
        }

        narrar_etapas_passo_2(indice + 1, ao_terminar);
      }, 2);
    }

    function narrar_etapas_confirmacao(indice, ao_terminar, limite) {
      limite = limite || falas_confirmacao.length;
      if (indice >= 2 && !confirmacao_final_disparada) return;
      if (indice >= limite) {
        ao_terminar();
        return;
      }

      marcar_linha_narrada(3, indice);
      tocar_narracao(falas_confirmacao[indice], function () {
        if (indice === limite - 1) {
          ao_terminar();
          return;
        }

        var id_sequencia = narracao_id;
        window.setTimeout(function () {
          if (atual !== PASSO_TIKTOK || id_sequencia !== narracao_id) return;
          narrar_etapas_confirmacao(indice + 1, ao_terminar, limite);
        }, 180);
      }, 3);
    }

    function alternar_mudo() {
        voz_mutada = !voz_mutada;
        atualizar_controles_voz();
        if (voz_mutada) {
          if (narracao_tocando && status_narracao[carta_fala_atual])
            status_narracao[carta_fala_atual].textContent = "Narração silenciada";
          if (window.speechSynthesis && narracao_tocando) {
            if (typeof window.speechSynthesis.pause === "function") {
              window.speechSynthesis.pause();
            } else {
              narracao_id++;
              window.speechSynthesis.cancel();
              narracao_pendente = true;
              narracao_tocando = false;
              carta_fala_pendente = carta_fala_atual;
            }
          }
          return;
        }

        if (narracao_tocando && status_narracao[carta_fala_atual])
          status_narracao[carta_fala_atual].textContent = "A voz está explicando...";
        if (narracao_pendente && texto_fala_atual && callback_fala_atual)
          tocar_narracao(texto_fala_atual, callback_fala_atual, carta_fala_pendente);
        else if (window.speechSynthesis && window.speechSynthesis.paused && typeof window.speechSynthesis.resume === "function")
          window.speechSynthesis.resume();
    }

    function repetir_card(carta) {
      if (voz_mutada) return;
      narracao_id++;
      parar_audio_narracao();
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      narracao_tocando = false;
      limpar_linha_narrada(carta, "A voz está explicando...");

      if (carta === 1)
        narrar_etapas_passo_1(0, function () {});
      else if (carta === 2)
        narrar_etapas_passo_2(0, concluir_narracao);
      else if (confirmacao_final_disparada)
        narrar_etapas_confirmacao(0, concluir_confirmacao);
      else
        narrar_etapas_confirmacao(0, concluir_falas_iniciais_confirmacao, 2);
    }

    for (var botao_mudo_i = 0; botao_mudo_i < botoes_mudo.length; botao_mudo_i++) {
      if (botoes_mudo[botao_mudo_i])
        botoes_mudo[botao_mudo_i].addEventListener("click", alternar_mudo);
    }

    for (var botao_repetir_i = 0; botao_repetir_i < botoes_repetir.length; botao_repetir_i++) {
      (function (carta) {
        if (botoes_repetir[carta - 1])
          botoes_repetir[carta - 1].addEventListener("click", function () { repetir_card(carta); });
      })(botao_repetir_i + 1);
    }

    if (botao_pular) {
      botao_pular.addEventListener("click", function () {
        if (atual !== PASSO_TIKTOK) return;
        narracao_id++;
        parar_audio_narracao();
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        narracao_tocando = false;
        narracao_pendente = false;
        callbacks_por_card[1] = null;
        card_concluido[1] = false;
        pausar_narracao(1, "Etapa 1 pulada");
        transicionar_para_passo_tiktok_2(true);
      });
    }
    atualizar_controles_voz();

    function mostrar(n, focar) {
      var etapa_anterior = atual;
      atual = Math.min(Math.max(n, 1), total);

      if (atual === PASSO_TIKTOK && !etapa_tiktok_narrada) {
        etapa_tiktok_narrada = true;
        if (usando_missao_ios()) {
          window.dispatchEvent(new CustomEvent("missao:ios-step2-open"));
        } else {
          if (passo_tiktok_1) passo_tiktok_1.hidden = false;
          if (passo_tiktok_2) passo_tiktok_2.hidden = true;
          if (passo_tiktok_3) passo_tiktok_3.hidden = true;
          if (imagem_confirmacao) imagem_confirmacao.hidden = true;
          if (cta) cta.hidden = true;
          if (botao_pular) botao_pular.hidden = false;
          limpar_linha_narrada(1, voz_mutada ? "Narração silenciada" : "A voz está explicando...");
          limpar_linha_narrada(2, voz_mutada ? "Narração silenciada" : "Narração pronta");
          if (voz_mutada) transicionar_para_passo_tiktok_2(false);
          else narrar_etapas_passo_1(
            0,
            function () { transicionar_para_passo_tiktok_2(true); }
          );
        }
      } else if (atual !== PASSO_TIKTOK) {
        etapa_tiktok_narrada = false;
        if (etapa_anterior === PASSO_TIKTOK) {
          narracao_id++;
          transicao_id++;
          narracao_tocando = false;
          narracao_pendente = false;
          texto_fala_atual = null;
          callback_fala_atual = null;
          carta_fala_atual = 1;
          carta_fala_pendente = 1;
          if (passo_tiktok_1) passo_tiktok_1.hidden = false;
          if (passo_tiktok_2) passo_tiktok_2.hidden = true;
          if (passo_tiktok_3) passo_tiktok_3.hidden = true;
          if (imagem_confirmacao) imagem_confirmacao.hidden = true;
          if (cta) cta.hidden = true;
          if (botao_pular) botao_pular.hidden = true;
          limpar_linha_narrada(1, "Narração pronta");
          limpar_linha_narrada(2, "Narração pronta");
        }
        if (etapa_anterior === PASSO_TIKTOK) {
          parar_audio_narracao();
          if (window.speechSynthesis) window.speechSynthesis.cancel();
        }
      }

      for (var i = 0; i < total; i++)
        etapas[i].classList.toggle("is-ativa", i + 1 === atual);

      for (var j = 0; j < trilha.length; j++) {
        trilha[j].classList.toggle("is-feito", j + 1 < atual);
        trilha[j].classList.toggle("is-atual", j + 1 === atual);
        if (j + 1 === atual) trilha[j].setAttribute("aria-current", "step");
        else trilha[j].removeAttribute("aria-current");
      }

      if (navegacao) navegacao.hidden = usando_missao_ios() || atual === PASSO_PERFIL || (atual === PASSO_TIKTOK && visitou_tiktok && tiktok_restante === 0 && !confirmacao_falhou);
      if (atual === PASSO_TIKTOK && !usando_missao_ios())
        carregar_previa_tiktok();
      seguir.hidden = usando_missao_ios() || (atual === PASSO_TIKTOK && !confirmacao_falhou);
      var trava = etapa_bloqueada(atual);
      seguir.disabled = trava !== "";
      seguir.textContent = trava || (atual === PASSO_TIKTOK ? "Tentar novamente" : "Continuar");

      voltar.disabled = atual === 1;

      if (focar) {
        var titulo = etapas[atual - 1].querySelector("h3");
        if (titulo) titulo.focus({ preventScroll: true });
      }

    }

    seguir.addEventListener("click", function () {
      if (atual === PASSO_TIKTOK) {
        enviar_pedido();
        return;
      }
      mostrar(atual + 1, true);
    });

    voltar.addEventListener("click", function () {
      mostrar(atual - 1, true);
    });

    if (cta) {
      cta.addEventListener("click", function () {
        if (visitou_tiktok) return;
        visitou_tiktok = true;
        mostrar_confirmacao_missao();
        registrar_pedido().then(function () {
          iniciar_espera_tiktok();
        }).catch(function (erro) {
          visitou_tiktok = false;
          narracao_id++;
          parar_audio_narracao();
          if (window.speechSynthesis) window.speechSynthesis.cancel();
          narracao_tocando = false;
          if (passo_tiktok_3) passo_tiktok_3.hidden = true;
          if (imagem_confirmacao) imagem_confirmacao.hidden = true;
          if (cta) cta.hidden = false;
          if (tiktok_relogio) clearInterval(tiktok_relogio);
          tiktok_relogio = null;
          tiktok_restante = 0;
          var ajuda = document.getElementById("tiktok-ajuda");
          if (ajuda) ajuda.textContent = erro.message;
          refrescar_nav();
        });
      });
    }

    function enviar_comentario_final(evento) {
      evento.preventDefault();
      var formulario = evento.currentTarget;
      var campo = formulario.querySelector("textarea");
      var comentario = campo ? campo.value.trim() : "";
      var lista = document.getElementById("feed-recebidos");
      if (!comentario || !perfil_valido() || !lista) return;

      var item = document.createElement("li");
      item.className = "feed__item feed__item--local";
      var avatar = document.createElement("span");
      avatar.className = "feed__avatar";
      avatar.setAttribute("aria-hidden", "true");
      var avatar_inicial = document.createElement("span");
      avatar_inicial.className = "feed__avatar-inicial";
      avatar_inicial.textContent = perfil.name.charAt(0).toUpperCase();
      var avatar_imagem = document.createElement("img");
      avatar_imagem.className = "feed__avatar-img";
      avatar_imagem.alt = "Avatar de " + perfil.name + " no Roblox";
      avatar_imagem.decoding = "async";
      avatar_imagem.referrerPolicy = "no-referrer";
      var avatar_fallback = "https://www.roblox.com/headshot-thumbnail/image?userId=" +
        encodeURIComponent(perfil.id) + "&width=150&height=150&format=png";
      avatar_imagem.onload = function () {
        avatar_imagem.classList.add("is-loaded");
      };
      avatar_imagem.onerror = function () {
        avatar_imagem.classList.remove("is-loaded");
        if (avatar_imagem.src !== avatar_fallback) avatar_imagem.src = avatar_fallback;
        else avatar_imagem.hidden = true;
      };
      avatar.appendChild(avatar_inicial);
      avatar.appendChild(avatar_imagem);
      avatar_imagem.src = perfil.avatarUrl || avatar_fallback;

      var corpo = document.createElement("div");
      corpo.className = "feed__corpo";
      var meta = document.createElement("p");
      meta.className = "feed__meta";
      var nome = document.createElement("strong");
      nome.textContent = perfil.name;
      var selo = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      selo.setAttribute("class", "feed__selo");
      selo.setAttribute("viewBox", "0 0 24 24");
      selo.setAttribute("aria-label", "Perfil Roblox confirmado");
      selo.setAttribute("role", "img");
      var circulo = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circulo.setAttribute("cx", "12");
      circulo.setAttribute("cy", "12");
      circulo.setAttribute("r", "10");
      var marca = document.createElementNS("http://www.w3.org/2000/svg", "path");
      marca.setAttribute("d", "m8 12.4 2.6 2.6L16 9.6");
      marca.setAttribute("fill", "none");
      marca.setAttribute("stroke", "currentColor");
      marca.setAttribute("stroke-width", "2.2");
      marca.setAttribute("stroke-linecap", "round");
      marca.setAttribute("stroke-linejoin", "round");
      selo.appendChild(circulo);
      selo.appendChild(marca);
      var tempo = document.createElement("span");
      tempo.className = "feed__tempo";
      tempo.setAttribute("data-segundos", "1");
      tempo.textContent = feed_tempo(1);
      meta.replaceChildren(nome, selo, tempo);

      var texto = document.createElement("p");
      texto.className = "feed__texto";
      texto.textContent = comentario;
      corpo.appendChild(meta);
      corpo.appendChild(texto);
      item.appendChild(avatar);
      item.appendChild(corpo);
      lista.insertBefore(item, lista.firstChild);
      if (formulario === formulario_comentario_ios) {
        formulario.dataset.enviado = "true";
      } else {
        comentario_final_enviado = true;
      }
      formulario.reset();
      formulario.hidden = true;
      var campo_nick = document.getElementById("nick");
      if (campo_nick) campo_nick.value = "";
      limpar_perfil();
      if (formulario === formulario_comentario_ios) {
        var etapa_ios = document.getElementById("ios-step2");
        if (etapa_ios) etapa_ios.hidden = true;
        window.dispatchEvent(new CustomEvent("missao:ios-step2-back"));
      } else {
        ir_para_etapa(PASSO_PERFIL);
      }
      var etapa_nick = wizard.querySelector('.etapa[data-passo="1"]');
      if (etapa_nick) etapa_nick.scrollIntoView({ behavior: "smooth", block: "start" });
      if (campo_nick) campo_nick.focus({ preventScroll: true });
    }

    if (formulario_comentario) formulario_comentario.addEventListener("submit", enviar_comentario_final);
    if (formulario_comentario_ios) formulario_comentario_ios.addEventListener("submit", enviar_comentario_final);

    refrescar_nav = function () {
      mostrar(atual, false);
    };

    ir_para_etapa = function (n) {
      mostrar(n, true);
    };

    window.addEventListener("missao:ios-step2-back", function () {
      missao_ios_forcada = false;
      var android_step = wizard.querySelector('.etapa[data-passo="2"]');
      if (android_step) {
        android_step.hidden = true;
        android_step.classList.remove("is-ativa");
      }
      ir_para_etapa(PASSO_PERFIL);
    });

    mostrar(atual, false);
  }

  function iniciar_link_tiktok() {
    var cta = document.getElementById("wizard-cta");
    if (!cta) return;

    var fallback = cta.getAttribute("data-fallback-link") || cta.href;
    var frame = document.getElementById("tiktok-preview-iframe");
    var placeholder = document.getElementById("tiktok-preview-placeholder");
    var placeholder_text = document.getElementById("tiktok-preview-placeholder-text");
    var link_missao = null;
    var tiktok_ativo = false;
    cta.href = fallback;
    function atualizar_previa(link) {
      var host = link.hostname.toLowerCase();
      var tiktok_https = link.protocol === "https:" && (host === "tiktok.com" || host.endsWith(".tiktok.com"));
      if (!frame || !placeholder || !placeholder_text) return;
      if (!tiktok_https) {
        frame.hidden = true;
        frame.removeAttribute("src");
        placeholder.hidden = false;
        placeholder_text.textContent = "A prévia está disponível para links HTTPS do TikTok.";
        return;
      }
      link_missao = link;
      if (tiktok_ativo) carregar_previa_tiktok();
    }
    carregar_previa_tiktok = function () {
      tiktok_ativo = true;
      if (!frame || !placeholder || !placeholder_text || !link_missao) return;
      placeholder.hidden = true;
      frame.hidden = false;
      if (frame.getAttribute("src") !== link_missao.href) frame.src = link_missao.href;
    };
    aplicar_link_missao = function (url) {
      var link;
      try {
        link = new URL(url);
        if (link.protocol !== "https:" && link.protocol !== "http:") throw new Error("Link do TikTok inválido.");
      } catch (error) {
        console.error("Falha ao atualizar o link do TikTok", error);
        return;
      }
      cta.href = link.toString();
      atualizar_previa(link);
    };
    aplicar_link_missao_ios = function (url) {
      var link;
      try {
        link = new URL(url);
        if (link.protocol !== "https:" && link.protocol !== "http:") throw new Error("Link do TikTok inválido.");
      } catch (error) {
        console.error("Falha ao atualizar o link do TikTok para iOS", error);
        return;
      }
      window.dispatchEvent(new CustomEvent("missao:ios-link-missao-atualizado", {
        detail: { url: link.toString() }
      }));
    };
  }

  function limpar_perfil() {
    if (busca_perfil_timer) {
      clearTimeout(busca_perfil_timer);
      busca_perfil_timer = null;
    }
    if (consulta_perfil_controller) {
      consulta_perfil_controller.abort();
      consulta_perfil_controller = null;
    }
    consulta_perfil += 1;
    perfil = null;
    perfil_confirmado = false;
    buscando_perfil = false;
    var status = document.getElementById("perfil-status");
    var card = document.getElementById("perfil-card");
    if (card) card.hidden = true;
    if (status) status.textContent = "";
    refrescar_nav();
  }

  function mensagem_erro_busca(resposta) {
    if (resposta && resposta.status === 404) return "Usuário não encontrado.";
    if (resposta && resposta.status === 429)
      return "Muitas buscas em pouco tempo. Aguarde alguns instantes e tente novamente.";
    if (resposta && resposta.status >= 500)
      return "O Roblox está indisponível no momento. Tente novamente em alguns instantes.";
    return "Não foi possível consultar o Roblox agora. Verifique sua conexão e tente novamente.";
  }

  function mostrar_perfil() {
    var card = document.getElementById("perfil-card");
    var avatar = document.getElementById("perfil-avatar");
    var nome = document.getElementById("perfil-nome");
    var display = document.getElementById("perfil-display");
    var id = document.getElementById("perfil-id");
    var link = document.getElementById("perfil-link");
    if (!card || !avatar || !nome || !display || !id || !link || !perfil) return;

    var avatarFallback = "https://www.roblox.com/headshot-thumbnail/image?userId=" + encodeURIComponent(perfil.id) + "&width=150&height=150&format=png";
    avatar.onerror = function () {
      if (avatar.src !== avatarFallback) {
        avatar.src = avatarFallback;
      } else {
        avatar.hidden = true;
      }
    };
    avatar.src = perfil.avatarUrl || avatarFallback;
    avatar.hidden = false;
    avatar.alt = "Avatar de " + perfil.name + " no Roblox";
    nome.textContent = "@" + perfil.name;
    display.textContent = perfil.displayName || perfil.name;
    id.textContent = "User ID: " + perfil.id;
    link.href = "https://www.roblox.com/users/" + encodeURIComponent(perfil.id) + "/profile";
    card.hidden = false;
    card.classList.remove("perfil-card--ok");
  }

  function buscar_perfil() {
    var campo = document.getElementById("nick");
    var status = document.getElementById("perfil-status");
    var nick = campo ? campo.value.trim() : "";

    if (!nick || nick.length < 3) {
      if (status) status.textContent = "Digite um username com pelo menos 3 caracteres.";
      perfil = null;
      perfil_confirmado = false;
      refrescar_nav();
      return;
    }

    var consulta_atual = ++consulta_perfil;
    consulta_perfil_controller = new AbortController();
    buscando_perfil = true;
    perfil = null;
    perfil_confirmado = false;
    if (status) status.textContent = "Buscando perfil oficial no Roblox...";
    refrescar_nav();

    fetch("/api/roblox-profile?username=" + encodeURIComponent(nick), {
      signal: consulta_perfil_controller.signal
    }).then(function (resposta) {
      if (!resposta.ok) throw mensagem_erro_busca(resposta);
      return resposta.json();
    }).then(function (payload) {
      if (consulta_atual !== consulta_perfil) return null;
      if (!payload || !payload.id) throw "Usuário não encontrado.";

      perfil = {
        id: payload.id,
        name: payload.name,
        displayName: payload.displayName,
        avatarUrl: payload.avatarUrl || ""
      };
      if (campo) campo.value = payload.name;
      if (status) status.textContent = "";
      mostrar_perfil();
    }).catch(function (erro) {
      if (consulta_atual !== consulta_perfil) return;
      perfil = null;
      perfil_confirmado = false;
      var card = document.getElementById("perfil-card");
      if (card) card.hidden = true;
      if (status)
        status.textContent = typeof erro === "string" ? erro : mensagem_erro_busca();
    }).then(function () {
      if (consulta_atual !== consulta_perfil) return;
      consulta_perfil_controller = null;
      buscando_perfil = false;
      refrescar_nav();
    });
  }

  function iniciar_nick() {
    var campo = document.getElementById("nick");
    var status = document.getElementById("perfil-status");
    if (!campo) return;

    campo.addEventListener("input", function () {
      limpar_perfil();
      var nick = campo.value.trim();
      if (!nick) return;
      if (nick.length < 3) {
        if (status) status.textContent = "Digite um username com pelo menos 3 caracteres.";
        return;
      }
      if (!/^[A-Za-z0-9_]{3,20}$/.test(nick)) {
        if (status) status.textContent = "Use apenas letras, números e _.";
        return;
      }
      busca_perfil_timer = window.setTimeout(buscar_perfil, 600);
    });

    var negar = document.getElementById("perfil-negar");
    if (negar) negar.addEventListener("click", function () {
      limpar_perfil();
      campo.focus();
    });
  }

  /* Nomes: as bases combinadas com os sufixos geram mais de 1.200 nicks diferentes. */

  var NOME_BASES = [
    "Gabs", "Lipe", "Yuri", "Juju", "Maria", "Pedrinho", "Cat", "Milinho",
    "Luana", "Thay", "Kauan", "Bia", "Rafa", "Duda", "Enzo", "Vitin",
    "Nina", "Caio", "Lele", "Murilo", "Sarah", "Theo", "Isa", "Davi",
    "Nick", "Lorena", "Gui", "Manu", "Arthur", "Yasmin", "Zeca", "Pyx",
    "Shirley", "Nathan", "Alice", "Breno", "Melzinha", "Igor", "Rebeca",
    "Samuka", "Nicoly", "Leo", "Ayla", "Junin", "Emilly", "Tuca", "Kaka",
    "Sofia", "Vini", "Helo", "Ryan", "Ana", "Jhonny", "Lari", "Peu"
  ];

  var NOME_SUFIXOS = [
    "Blox", "Craft", "Play", "Plays_", "Gamer", "_YT", "zin", "zinha",
    "Robloxer", "007", "22", "_BR", "Pro", "059", "_off", "77",
    "Games", "0273", "Oficial", "_2010", "666", "_Blox", "TV", "13"
  ];

  var FEED_TEXTOS = [
    "demorou 2 dias mas caiu certinho",
    "meu primo tbm recebeu, é real",
    "recebi 10k agora, tô passado",
    "falaram 2 a 7 dias, no 4º dia caiu",
    "achei q era fake mas caiu na hora kkkkk",
    "melhor site que já usei, sério",
    "caiu tudo na conta, obrigada msm",
    "fiz tudo direitinho e deu bom",
    "usei conta nova no tiktok lite e foi",
    "mandei a print e no outro dia chegou",
    "testei com 100 primeiro, funcionou",
    "já é a segunda vez que recebo",
    "meu irmão não acreditou kkkk",
    "chegou certinho no nick que eu botei",
    "só demorou pq mandei a print errada",
    "valeu demais, comprei minha skin",
    "tava desconfiado mas veio mesmo",
    "recebi ontem de noite, tudo certo",
    "indiquei pros amigos da escola",
    "sério q funciona mesmo?? recebi agr",
    "caiu 1.700 pra mim, top demais",
    "segui os 4 passos e foi tranquilo",
    "primeira vez que dá certo pra mim",
    "obrigado, tava querendo esse jogo",
    "chegou no mesmo dia, rapidinho",
    "conferi na conta e tava lá",
    "meu amigo recebeu 5k, agora eu tbm",
    "processo simples, valeu mesmo"
  ];

  var NOMES = (function () {
    var todos = [];
    for (var b = 0; b < NOME_BASES.length; b++) {
      for (var s = 0; s < NOME_SUFIXOS.length; s++) {
        todos.push(NOME_BASES[b] + NOME_SUFIXOS[s]);
      }
    }
    for (var i = todos.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var troca = todos[i];
      todos[i] = todos[j];
      todos[j] = troca;
    }
    return todos;
  })();

  var nome_indice = Math.floor(Math.random() * NOMES.length);

  function proximo_nome() {
    var nome = NOMES[nome_indice % NOMES.length];
    nome_indice += 1;
    return nome;
  }

  function sortear(lista) {
    return lista[Math.floor(Math.random() * lista.length)];
  }

  function tom_do_nome(nome) {
    var soma = 0;
    for (var i = 0; i < nome.length; i++) soma = (soma * 31 + nome.charCodeAt(i)) % 360;
    return soma;
  }

  function carregar_avatar_feed(avatar, nome) {
    var caixa = avatar;
    var imagem = caixa.querySelector(".feed__avatar-img");
    if (!imagem) return;

    fetch("/api/roblox-profile?username=" + encodeURIComponent(nome), {
      headers: { "Accept": "application/json" },
      cache: "default"
    }).then(function (resposta) {
      if (!resposta.ok) throw new Error("Avatar não encontrado.");
      return resposta.json();
    }).then(function (perfil) {
      if (!perfil || !perfil.avatarUrl) throw new Error("Avatar indisponível.");
      imagem.alt = "Avatar de " + (perfil.name || nome) + " no Roblox";
      imagem.referrerPolicy = "no-referrer";
      imagem.onload = function () {
        imagem.classList.add("is-loaded");
      };
      imagem.onerror = function () {
        imagem.classList.remove("is-loaded");
        if (imagem.src.indexOf("roblox.com/headshot-thumbnail") === -1) {
          imagem.src = "https://www.roblox.com/headshot-thumbnail/image?userId=" +
            encodeURIComponent(perfil.id) + "&width=150&height=150&format=png";
        }
      };
      imagem.src = perfil.avatarUrl;
    }).catch(function () {
      imagem.classList.remove("is-loaded");
    });
  }

  function feed_tempo(segundos) {
    if (segundos < 60) return "há " + segundos + " seg";
    if (segundos < 3600) return "há " + Math.floor(segundos / 60) + " min";
    return "há " + Math.floor(segundos / 3600) + " h";
  }

  function feed_montar(nome, texto, segundos) {
    var item = document.createElement("li");
    item.className = "feed__item";
    item.style.setProperty("--avatar", String(tom_do_nome(nome)));
    item.innerHTML =
      '<span class="feed__avatar">' +
      '<span class="feed__avatar-inicial" aria-hidden="true"></span>' +
      '<img class="feed__avatar-img" alt="" decoding="async" referrerpolicy="no-referrer">' +
      "</span>" +
      '<div class="feed__corpo">' +
      '<p class="feed__meta"><strong></strong>' +
      '<svg class="feed__selo" viewBox="0 0 24 24" aria-label="verificado" role="img">' +
      '<circle cx="12" cy="12" r="10"/>' +
      '<path d="m8 12.4 2.6 2.6L16 9.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      "</svg>" +
      '<span class="feed__tempo"></span></p>' +
      '<p class="feed__texto"></p>' +
      "</div>";

    var avatar = item.querySelector(".feed__avatar");
    avatar.querySelector(".feed__avatar-inicial").textContent = nome.charAt(0).toUpperCase();
    carregar_avatar_feed(avatar, nome);
    item.querySelector(".feed__meta strong").textContent = nome;
    item.querySelector(".feed__texto").textContent = texto;

    var tempo = item.querySelector(".feed__tempo");
    tempo.setAttribute("data-segundos", String(segundos));
    tempo.textContent = feed_tempo(segundos);
    return item;
  }

  function iniciar_feed() {
    var lista = document.getElementById("feed-recebidos");
    if (!lista) return;

    var TOTAL = 6;
    var textos_recentes = [];

    function proximo_texto() {
      var texto = sortear(FEED_TEXTOS);
      var tentativas = 0;
      while (textos_recentes.indexOf(texto) !== -1 && tentativas < 20) {
        texto = sortear(FEED_TEXTOS);
        tentativas += 1;
      }
      textos_recentes.push(texto);
      if (textos_recentes.length > 8) textos_recentes.shift();
      return texto;
    }

    /* Cada visita comeca com uma leva nova, com idades ja espalhadas. */
    lista.textContent = "";
    var idade = 5 + Math.floor(Math.random() * 40);
    for (var i = 0; i < TOTAL; i++) {
      lista.appendChild(feed_montar(proximo_nome(), proximo_texto(), idade));
      idade += 60 + Math.floor(Math.random() * 420);
    }

    function envelhecer(passo) {
      var marcas = lista.querySelectorAll(".feed__tempo");
      for (var i = 0; i < marcas.length; i++) {
        var segundos = parseInt(marcas[i].getAttribute("data-segundos"), 10);
        if (isNaN(segundos)) segundos = 0;
        segundos += passo;
        marcas[i].setAttribute("data-segundos", String(segundos));
        marcas[i].textContent = feed_tempo(segundos);
      }
    }

    function adicionar() {
      if (document.hidden) return;
      var novo = feed_montar(proximo_nome(), proximo_texto(), 1 + Math.floor(Math.random() * 25));
      novo.classList.add("feed__item--novo");
      lista.insertBefore(novo, lista.firstChild);
      while (lista.children.length > TOTAL) {
        var remover = lista.lastElementChild;
        if (remover && remover.classList.contains("feed__item--local")) remover = remover.previousElementSibling;
        if (!remover) break;
        lista.removeChild(remover);
      }
    }

    setInterval(function () {
      if (!document.hidden) envelhecer(15);
    }, 15000);

    /* Troca lenta: um comentario novo a cada 2 a 5 minutos. */
    function agendar_feed() {
      setTimeout(function () {
        adicionar();
        agendar_feed();
      }, 120000 + Math.random() * 180000);
    }

    agendar_feed();
  }

  function iniciar_popups() {
    var caixa = document.getElementById("popups");
    if (!caixa) return;

    function mostrar() {
      if (document.hidden) return;

      var popup = document.createElement("div");
      popup.className = "popup";
      popup.innerHTML =
        '<span class="popup__icone" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round">' +
        '<rect x="7" y="7" width="10" height="10" rx="2" transform="rotate(45 12 12)"/>' +
        "</svg></span>" +
        '<span class="popup__texto"><strong></strong> <em>Concluiu a missão</em></span>';

      popup.querySelector(".popup__texto strong").textContent = proximo_nome();

      caixa.appendChild(popup);
      while (caixa.children.length > 2) caixa.removeChild(caixa.firstElementChild);

      setTimeout(function () {
        popup.classList.add("is-saindo");
        setTimeout(function () {
          if (popup.parentNode) popup.parentNode.removeChild(popup);
        }, 400);
      }, 4200);
    }

    /* Um popup a cada 10 a 30 segundos. */
    function agendar_popup() {
      setTimeout(function () {
        mostrar();
        agendar_popup();
      }, 10000 + Math.random() * 20000);
    }

    setTimeout(mostrar, 4000);
    agendar_popup();
  }

  function ticker_item(nome) {
    var item = document.createElement("span");
    item.className = "ticker__item";
    item.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="ticker__moeda" d="M12 2.6 20.4 7.3v9.4L12 21.4 3.6 16.7V7.3Z"/>' +
      '<path class="ticker__nucleo" d="M12 7.4 16.2 9.7v4.6L12 16.6 7.8 14.3V9.7Z"/>' +
      "</svg><strong></strong><em>Resgatou seus robux</em>";
    item.querySelector("strong").textContent = nome;
    return item;
  }

  function iniciar_ticker() {
    var ticker = document.getElementById("ticker");
    if (!ticker) return;

    var linha = ticker.querySelector(".ticker__linha");
    if (!linha) return;

    var TOTAL = 10;
    var dados = [];
    for (var i = 0; i < TOTAL; i++) {
      dados.push({ nome: proximo_nome() });
    }

    /* A lista entra duas vezes para o laco fechar sem emenda. */
    linha.textContent = "";
    for (var volta = 0; volta < 2; volta++) {
      for (var j = 0; j < dados.length; j++) {
        linha.appendChild(ticker_item(dados[j].nome));
      }
    }
  }

  /* Tutorial em video: troque pelo id do YouTube quando o video existir.
     Ex.: https://youtu.be/dQw4w9WgXcQ  ->  var TUTORIAL_VIDEO = "dQw4w9WgXcQ"; */
  var TUTORIAL_VIDEO = "Ik-MOYlJAD4";

  function iniciar_tutorial() {
    var modal = document.getElementById("modal-tutorial");
    var abrir = document.getElementById("abrir-tutorial");
    var palco = document.getElementById("modal-tutorial-video");
    if (!modal || !abrir || !palco) return;

    var aberto = false;

    function montar_video() {
      palco.textContent = "";

      if (!TUTORIAL_VIDEO) {
        var espera = document.createElement("div");
        espera.className = "modal__espera";
        espera.innerHTML =
          "<strong>Vídeo chegando</strong>" +
          "<span>O tutorial em vídeo vai ser publicado aqui em breve.</span>";
        palco.appendChild(espera);
        return;
      }

      var quadro = document.createElement("iframe");
      quadro.src =
        "https://www.youtube-nocookie.com/embed/" +
        encodeURIComponent(TUTORIAL_VIDEO) +
        "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
      quadro.title = "Tutorial da missão";
      quadro.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
      quadro.setAttribute("allowfullscreen", "");
      quadro.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      palco.appendChild(quadro);
    }

    function abrir_modal() {
      if (aberto) return;
      aberto = true;
      modal.hidden = false;
      document.body.classList.add("tem-modal");
      montar_video();
      var fechar = modal.querySelector(".modal__fechar");
      if (fechar) fechar.focus();
    }

    function fechar_modal() {
      if (!aberto) return;
      aberto = false;
      modal.hidden = true;
      document.body.classList.remove("tem-modal");
      palco.textContent = "";
      abrir.focus();
    }

    abrir.addEventListener("click", abrir_modal);

    var gatilhos = modal.querySelectorAll("[data-fechar-tutorial]");
    for (var i = 0; i < gatilhos.length; i++) {
      gatilhos[i].addEventListener("click", fechar_modal);
    }

    document.addEventListener("keydown", function (evento) {
      if (!aberto) return;

      if (evento.key === "Escape" || evento.key === "Esc") {
        fechar_modal();
        return;
      }

      if (evento.key !== "Tab") return;

      /* Mantem o foco preso dentro do modal. */
      var focaveis = modal.querySelectorAll("button, iframe, a[href]");
      if (!focaveis.length) return;
      var primeiro = focaveis[0];
      var ultimo = focaveis[focaveis.length - 1];

      if (evento.shiftKey && document.activeElement === primeiro) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primeiro.focus();
      }
    });
  }

  /* Tempo minimo entre abrir o TikTok Lite e liberar o proximo passo. */
  var ESPERA_TIKTOK = 60;

  function iniciar_espera_tiktok() {
    if (tiktok_relogio) return;

    var bloco = document.getElementById("tiktok-espera");
    var conta = document.getElementById("tiktok-espera-conta");
    var texto = document.getElementById("tiktok-espera-texto");
    var barra = document.getElementById("tiktok-espera-progresso");
    var topo = document.getElementById("tiktok-espera-topo");
    var barra_area = document.getElementById("tiktok-espera-barra");
    var cta = document.getElementById("wizard-cta");
    var botao_voltar = document.getElementById("wizard-voltar");
    var navegacao = document.querySelector(".wizard__nav");
    tiktok_restante = ESPERA_TIKTOK;
    if (cta) cta.classList.remove("btn--pulsando");
    if (botao_voltar) botao_voltar.hidden = false;
    if (navegacao) navegacao.hidden = false;
    if (bloco) bloco.hidden = false;
    if (bloco) bloco.classList.remove("espera--pronta");
    if (topo) topo.hidden = false;
    if (barra_area) barra_area.hidden = false;

    function pintar() {
      var feito = ESPERA_TIKTOK - tiktok_restante;
      if (conta) conta.textContent = tiktok_restante > 0 ? tiktok_restante + "s" : "Pronto";
      if (barra) barra.style.width = Math.round((feito / ESPERA_TIKTOK) * 100) + "%";
    }

    pintar();

    tiktok_relogio = setInterval(function () {
      tiktok_restante -= 1;

      if (tiktok_restante <= 0) {
        tiktok_restante = 0;
        clearInterval(tiktok_relogio);
        tiktok_relogio = null;
        if (bloco) bloco.classList.add("espera--pronta");
        if (texto) texto.textContent = "Tempo concluído. Verificando sua participação...";
        if (bloco) bloco.hidden = true;
        if (botao_voltar) botao_voltar.hidden = true;
        if (navegacao) navegacao.hidden = true;
        narrar_confirmacao_final();
        enviar_pedido();
      }

      pintar();
      refrescar_nav();
    }, 1000);

    refrescar_nav();
  }

  function aplicar_promocao(data) {
    if (!data || typeof data.ativa !== "boolean" || !Number.isInteger(data.quantidade_robux) || !Number.isInteger(data.quantidade_usuarios) || !Number.isInteger(data.quantidade_usuarios_total)) throw new Error("Resposta da promoção inválida.");
    var destaque = document.getElementById("promocao-destaque");
    var usuarios = document.getElementById("promocao-usuarios");
    var quantidade = document.getElementById("quantidade-resgate");
    if (!destaque || !usuarios || !quantidade) return;
    if (data.ativa) {
      usuarios.textContent = data.quantidade_usuarios + "/" + data.quantidade_usuarios_total;
      quantidade.textContent = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(data.quantidade_robux);
      destaque.hidden = false;
    } else {
      destaque.hidden = true;
      quantidade.textContent = "30K";
    }
  }

  function atualizar_estado_site() {
    if (estado_site_em_andamento || Date.now() - ultima_consulta_estado_site < 1000) return;
    estado_site_em_andamento = true;
    ultima_consulta_estado_site = Date.now();
    fetch("/api/site-state", { cache: "no-store" }).then(function (resposta) {
      if (!resposta.ok) throw new Error("Não foi possível atualizar as configurações do site.");
      return resposta.json();
    }).then(function (data) {
      if (!data || typeof data.url !== "string" || !data.promocao) throw new Error("Resposta das configurações do site inválida.");
      aplicar_link_missao(data.url);
      aplicar_link_missao_ios(typeof data.url_ios === "string" ? data.url_ios : data.url);
      aplicar_promocao(data.promocao);
    }).catch(function (erro) {
      console.error("Falha ao atualizar as configurações do site", erro);
    }).finally(function () {
      estado_site_em_andamento = false;
    });
  }

  function iniciar() {
    iniciar_link_tiktok();
    atualizar_estado_site();
    window.setInterval(function () {
      if (!document.hidden) atualizar_estado_site();
    }, 5000);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) atualizar_estado_site();
    });
    iniciar_wizard();
    iniciar_nick();
    iniciar_ticker();
    iniciar_tutorial();
    iniciar_feed();
    iniciar_popups();
    ativar_revelacao();

  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();
