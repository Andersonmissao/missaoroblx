(function () {
  "use strict";

  var stage = document.getElementById("ios-step2");
  if (!stage) return;

  var cards = {
    1: document.getElementById("ios-passo-1"),
    2: document.getElementById("ios-passo-2"),
    3: document.getElementById("ios-passo-3")
  };
  var lines = {
    1: [
      "Oi! Agora vou te explicar tudo antes de você sair do site.",
      "Primeiro, instale a Temu pela Play Store e espere terminar. Pule esta etapa se você já tiver o aplicativo.",
      "Depois, abra a Temu e faça loguin com sua conta.",
      "Feche o aplicativo e volte aqui para a próxima etapa."
    ],
    2: [
      "Agora é a hora da missão.",
      "Toque no botão \"Baixe e Ganhe\", onde o dedinho está apontando.",
      "Lá dentro, toque novamente no mesmo botão e espere o aplicativo abrir sozinho.",
      "Quando o aplicativo carregar, não mexa, aguarde aparecer a mensagem \"Você aceitou meu convite\"."
    ],
    3: [
      "Ótimo, você abriu o link!",
      "Fique na temu por alguns segundos até aparecer a mensagem (Você aceitou meu convite).",
      "Sua participação foi registrada. Certifique-se de que esta tela apareceu para você na Temu.",
      "Se sim! Deixe um comentario e depois clique em finalizar enquanto conferimos tudo antes de enviar seus robux."
    ]
  };
  var narration_audio = {
    1: [
      "/audio/narracao/ios-passo-1-1.mp3",
      "/audio/narracao/ios-passo-1-2.mp3",
      "/audio/narracao/ios-passo-1-3.mp3",
      "/audio/narracao/ios-passo-1-4.mp3"
    ],
    2: [
      "/audio/narracao/ios-passo-2-1.mp3",
      "/audio/narracao/ios-passo-2-2.mp3",
      "/audio/narracao/ios-passo-2-3.mp3",
      "/audio/narracao/ios-passo-2-4.mp3"
    ],
    3: [
      "/audio/narracao/ios-passo-3-1.mp3",
      "/audio/narracao/ios-passo-3-2.mp3",
      "/audio/narracao/ios-passo-3-3.mp3",
      "/audio/narracao/ios-passo-3-4.mp3"
    ]
  };
  var progress = {
    1: document.querySelectorAll("#ios-narracao-progresso-1 span"),
    2: document.querySelectorAll("#ios-narracao-progresso-2 span"),
    3: document.querySelectorAll("#ios-narracao-progresso-3 span")
  };
  var status = {
    1: document.getElementById("ios-narracao-status-1"),
    2: document.getElementById("ios-narracao-status-2"),
    3: document.getElementById("ios-narracao-status-3")
  };
  var text = {
    1: document.getElementById("ios-narracao-texto-1"),
    2: document.getElementById("ios-narracao-texto-2"),
    3: document.getElementById("ios-narracao-texto-3")
  };
  var preview = document.getElementById("ios-step2-cta");
  var frame = document.getElementById("ios-step2-iframe");
  var placeholder = document.getElementById("ios-step2-placeholder");
  var placeholder_text = document.getElementById("ios-step2-placeholder-text");
  var skip = document.getElementById("ios-step2-pular");
  var back = document.getElementById("ios-step2-voltar");
  var retry = document.getElementById("ios-step2-tentar");
  var finish = document.getElementById("ios-step2-concluir");
  var wait = document.getElementById("ios-step2-espera");
  var wait_text = document.getElementById("ios-step2-espera-texto");
  var wait_count = document.getElementById("ios-step2-espera-conta");
  var wait_progress = document.getElementById("ios-step2-espera-progresso");
  var message = document.getElementById("ios-step2-status");
  var comment_form = document.getElementById("ios-comentario-final-form");
  var replay = [
    document.getElementById("ios-voz-repetir-1"),
    document.getElementById("ios-voz-repetir-2"),
    document.getElementById("ios-voz-repetir-3")
  ];
  var state = {
    session: 0,
    narration: 0,
    visited: false,
    order_id: null,
    order_pending: false,
    confirming: false,
    completed: false,
    timer_finished: false,
    card3_waiting: false,
    countdown_end: 0,
    timer: null
  };
  var mission_url = "https://www.tiktok.com/";
  var stage_activated = false;
  var audios_prepared = false;
  var countdown_seconds = 60;
  var audios_narracao = {};
  var audio_narracao_atual = null;
  var audio_narracao_timeout = null;

  function preparar_audios_narracao() {
    if (!window.Audio) return;
    for (var card = 1; card <= 3; card++) {
      for (var i = 0; i < narration_audio[card].length; i++) {
        var source = narration_audio[card][i];
        var audio = new Audio();
        audio.preload = "auto";
        audio.src = source;
        audios_narracao[source] = audio;
      }
    }
  }

  function parar_audio_narracao() {
    if (audio_narracao_timeout !== null) {
      window.clearTimeout(audio_narracao_timeout);
      audio_narracao_timeout = null;
    }
    if (!audio_narracao_atual) return;
    var audio = audio_narracao_atual;
    audio_narracao_atual = null;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.currentTime = 0;
  }

  function set_mission_url(value) {
    var url;
    try {
      url = new URL(value);
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
    } catch (error) {
      return;
    }

    mission_url = url.toString();
    if (!stage_activated) return;
    preview.href = mission_url;
    if (url.protocol !== "https:") {
      frame.hidden = true;
      frame.removeAttribute("src");
      placeholder.hidden = false;
      placeholder_text.textContent = "A prévia está disponível para links HTTPS.";
      return;
    }

    var hostname = url.hostname.toLowerCase();
    var dominio_temu = hostname === "temu.com" || hostname.endsWith(".temu.com") || hostname === "temu.to" || hostname.endsWith(".temu.to");
    var preview_url = dominio_temu ? "/images/temu-ios-preview.html?v=ios-preview-invite-2" : mission_url;
    placeholder.hidden = true;
    frame.hidden = false;
    if (frame.getAttribute("src") !== preview_url) frame.src = preview_url;
  }

  function cancel_narration() {
    state.narration += 1;
    parar_audio_narracao();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }

  function speak_with_synthesis(line, done, session_id, narration_id) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      done();
      return;
    }

    var utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = "pt-BR";
    var completed = false;
    var timeout = window.setTimeout(complete, Math.max(10000, line.length * 140));

    function complete() {
      if (completed) return;
      completed = true;
      window.clearTimeout(timeout);
      if (session_id !== state.session || narration_id !== state.narration) return;
      done();
    }

    utterance.onend = complete;
    utterance.onerror = complete;

    try {
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      complete();
    }
  }

  function speak(line, done, session_id, narration_id, audio_path) {
    if (!audio_path || !window.Audio) {
      speak_with_synthesis(line, done, session_id, narration_id);
      return;
    }

    var audio = audios_narracao[audio_path] || new Audio(audio_path);
    audio.preload = "auto";
    audio.currentTime = 0;
    audio_narracao_atual = audio;
    var completed = false;
    audio_narracao_timeout = window.setTimeout(fallback_to_synthesis, 30000);

    function clear_audio() {
      if (audio_narracao_timeout !== null) {
        window.clearTimeout(audio_narracao_timeout);
        audio_narracao_timeout = null;
      }
      audio.onended = null;
      audio.onerror = null;
      if (audio_narracao_atual === audio) audio_narracao_atual = null;
    }

    function fallback_to_synthesis() {
      if (completed) return;
      completed = true;
      clear_audio();
      audio.pause();
      audio.currentTime = 0;
      if (session_id !== state.session || narration_id !== state.narration) return;
      speak_with_synthesis(line, done, session_id, narration_id);
    }

    audio.onended = function () {
      if (completed) return;
      completed = true;
      clear_audio();
      if (session_id !== state.session || narration_id !== state.narration) return;
      done();
    };
    audio.onerror = fallback_to_synthesis;

    try {
      var playback = audio.play();
      if (playback && typeof playback.catch === "function") playback.catch(fallback_to_synthesis);
    } catch (error) {
      fallback_to_synthesis();
    }
  }

  function animate(element) {
    if (!element) return;
    element.classList.remove("tiktok-passo-entra-esquerda");
    void element.offsetWidth;
    element.classList.add("tiktok-passo-entra-esquerda");
  }

  function set_progress(card, index) {
    for (var i = 0; i < progress[card].length; i++) {
      progress[card][i].classList.toggle("is-concluida", i < index);
      progress[card][i].classList.toggle("is-falando", i === index);
    }
  }

  function play_card(card, on_done, start_index) {
    parar_audio_narracao();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (card === 3) state.card3_waiting = false;
    var narration_id = ++state.narration;
    var session_id = state.session;

    function play_line(index) {
      if (session_id !== state.session || narration_id !== state.narration) return;
      if (card === 3 && index === 2 && !state.timer_finished) {
        state.card3_waiting = true;
        progress[card][index - 1].classList.add("is-concluida");
        progress[card][index - 1].classList.remove("is-falando");
        status[card].textContent = "Aguardando o fim do timer";
        return;
      }
      if (card === 3 && index === 3 && comment_form && comment_form.dataset.enviado !== "true") {
        comment_form.hidden = false;
        finish.hidden = true;
      }
      if (index >= lines[card].length) {
        status[card].textContent = "Narração concluída";
        cards[card].classList.add("is-concluida");
        for (var i = 0; i < progress[card].length; i++) {
          progress[card][i].classList.add("is-concluida");
          progress[card][i].classList.remove("is-falando");
        }
        if (on_done) on_done();
        return;
      }

      text[card].textContent = lines[card][index];
      status[card].textContent = "A voz está explicando...";
      set_progress(card, index);
      speak(lines[card][index], function () {
        window.setTimeout(function () { play_line(index + 1); }, 180);
      }, session_id, narration_id, narration_audio[card] && narration_audio[card][index]);
    }

    for (var focus_card = 1; focus_card <= 3; focus_card++)
      cards[focus_card].classList.toggle("is-em-foco", focus_card === card);
    cards[card].classList.remove("is-concluida");
    play_line(typeof start_index === "number" ? start_index : 0);
  }

  function reveal_second_card() {
    if (cards[2].hidden) {
      cards[2].hidden = false;
      animate(cards[2]);
    }
    if (preview.hidden) {
      preview.hidden = false;
      animate(preview);
    }
    skip.hidden = true;
    play_card(2);
  }

  function clear_timer() {
    if (state.timer) window.clearInterval(state.timer);
    state.timer = null;
    state.countdown_end = 0;
  }

  function reset() {
    state.session += 1;
    stage_activated = true;
    if (!audios_prepared) {
      preparar_audios_narracao();
      audios_prepared = true;
    }
    set_mission_url(mission_url);
    state.visited = false;
    state.order_id = null;
    state.order_pending = false;
    state.confirming = false;
    state.completed = false;
    state.timer_finished = false;
    state.card3_waiting = false;
    clear_timer();
    cancel_narration();

    var android_step = document.querySelector('.etapa[data-passo="2"]');
    if (android_step) {
      android_step.hidden = true;
      android_step.classList.remove("is-ativa");
    }
    stage.hidden = false;
    cards[1].hidden = false;
    cards[2].hidden = true;
    cards[3].hidden = true;
    preview.hidden = true;
    wait.hidden = true;
    skip.hidden = false;
    retry.hidden = true;
    finish.hidden = true;
    if (comment_form) {
      comment_form.hidden = true;
      delete comment_form.dataset.enviado;
    }
    back.disabled = false;
    preview.classList.remove("btn--pulsando");
    message.textContent = "";
    wait_text.textContent = "Aguarde enquanto confirmamos sua missão...";
    wait_count.textContent = countdown_seconds + "s";
    wait_progress.style.width = "0%";

    for (var card = 1; card <= 3; card++) {
      cards[card].classList.remove("is-concluida", "is-em-foco");
      cards[card].classList.toggle("is-em-foco", card === 1);
      status[card].textContent = card === 1 ? "A narração está pronta" : "Narração pronta";
      text[card].textContent = lines[card][0];
      for (var i = 0; i < progress[card].length; i++)
        progress[card][i].classList.remove("is-concluida", "is-falando");
    }

    play_card(1, reveal_second_card);
  }

  function current_username() {
    var element = document.getElementById("perfil-nome");
    var username = element ? element.textContent.trim().replace(/^@/, "") : "";
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username))
      throw new Error("Confirme seu nick do Roblox antes de iniciar a missão.");
    return username;
  }

  function read_response(response) {
    return response.json().catch(function () { return {}; }).then(function (payload) {
      if (!response.ok) throw new Error(payload.error || "Não foi possível registrar a missão.");
      return payload;
    });
  }

  function start_order() {
    if (state.order_pending || state.order_id) return;

    var session_id = state.session;
    var username;
    try {
      username = current_username();
    } catch (error) {
      state.visited = false;
      message.textContent = error.message;
      return false;
    }

    state.order_pending = true;
    message.textContent = "Registrando sua missão...";
    back.disabled = true;
    fetch("/api/pedidos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nick_roblox: username,
        quantidade_robux: 30000,
        informacoes: "Missão da Temu iniciada (iOS)"
      })
    }).then(read_response).then(function (payload) {
      if (session_id !== state.session) return;
      if (!payload.pedido || !payload.pedido.id)
        throw new Error("A resposta do pedido está incompleta.");
      state.order_id = payload.pedido.id;
      state.order_pending = false;
      back.disabled = false;
      message.textContent = "";
      start_countdown();
    }).catch(function (error) {
      if (session_id !== state.session) return;
      state.order_pending = false;
      state.visited = false;
      back.disabled = false;
      state.card3_waiting = false;
      cards[3].hidden = true;
      cancel_narration();
      message.textContent = error.message;
    });
    return true;
  }

  function start_countdown() {
    state.countdown_end = Date.now() + countdown_seconds * 1000;
    wait.hidden = false;
    preview.hidden = true;
    wait_text.textContent = "Aguarde enquanto confirmamos sua missão...";

    function update_countdown() {
      var remaining = Math.max(0, Math.ceil((state.countdown_end - Date.now()) / 1000));
      wait_count.textContent = remaining > 0 ? remaining + "s" : "Pronto";
      wait_progress.style.width = Math.round(((countdown_seconds - remaining) / countdown_seconds) * 100) + "%";
      if (!remaining) {
        clear_timer();
        state.timer_finished = true;
        confirm_order();
      }
    }

    update_countdown();
    state.timer = window.setInterval(update_countdown, 1000);
  }

  function confirm_order() {
    if (!state.order_id || state.confirming || state.completed) return;
    state.confirming = true;
    wait.hidden = true;
    if (state.card3_waiting) play_card(3, null, 2);
    message.textContent = "Verificando sua participação...";
    retry.hidden = true;

    var username;
    try {
      username = current_username();
    } catch (error) {
      state.confirming = false;
      message.textContent = error.message;
      retry.hidden = false;
      return;
    }

    fetch("/api/pedidos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pedido_id: state.order_id, nick_roblox: username })
    }).then(read_response).then(function () {
      state.confirming = false;
      state.completed = true;
      message.textContent = "Sua participação foi registrada.";
      finish.hidden = !!(comment_form && !comment_form.hidden);
      retry.hidden = true;
      cards[3].classList.add("is-concluida");
    }).catch(function (error) {
      state.confirming = false;
      message.textContent = "Não foi possível confirmar a missão: " + error.message;
      retry.hidden = false;
    });
  }

  preview.addEventListener("click", function (event) {
    if (state.visited || state.order_pending) {
      event.preventDefault();
      return;
    }

    state.visited = true;
    preview.classList.remove("btn--pulsando");
    if (!start_order()) {
      event.preventDefault();
      return;
    }
    if (cards[3].hidden) {
      cards[3].hidden = false;
      animate(cards[3]);
    }
    play_card(3);
  });

  skip.addEventListener("click", function () {
    if (!stage.hidden && !state.visited && cards[2].hidden) {
      cancel_narration();
      cards[1].classList.add("is-concluida");
      status[1].textContent = "Etapa pulada";
      reveal_second_card();
    }
  });

  function leave_step2() {
    window.dispatchEvent(new CustomEvent("missao:ios-step2-back"));
  }

  window.addEventListener("missao:ios-step2-back", function () {
    clear_timer();
    cancel_narration();
    stage.hidden = true;
    stage_activated = false;
  });

  back.addEventListener("click", leave_step2);
  retry.addEventListener("click", confirm_order);
  finish.addEventListener("click", leave_step2);

  for (var i = 0; i < replay.length; i++) {
    (function (card) {
      replay[card - 1].addEventListener("click", function () {
        if (!cards[card].hidden) play_card(card);
      });
    })(i + 1);
  }

  window.addEventListener("missao:ios-link-missao-atualizado", function (event) {
    if (event.detail && event.detail.url) set_mission_url(event.detail.url);
  });
  window.addEventListener("missao:ios-step2-open", reset);
})();
