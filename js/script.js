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
  var enviando_pedido = false;
  var pedido_id = null;
  var registrando_pedido = false;
  var ir_para_etapa = function () {};

  function mostrar_pagina_concluida() {
    var pagina = document.getElementById("pagina-concluida");
    if (pagina) pagina.hidden = false;
    document.body.classList.add("tem-modal");
  }

  function enviar_pedido() {
    if (enviando_pedido) return;
    if (!pedido_id || !visitou_tiktok || tiktok_restante > 0) return;
    var comprovante = document.getElementById("comprovante");
    var status = document.getElementById("comprovante-status");
    var arquivo = comprovante && comprovante.files && comprovante.files[0];
    if (!arquivo || !arquivo_permitido(arquivo)) {
      if (status) status.textContent = "Selecione o comprovante antes de confirmar.";
      return;
    }
    if (arquivo.size > 12 * 1024 * 1024) {
      if (status) status.textContent = "O comprovante precisa ter até 12 MB.";
      return;
    }
    enviando_pedido = true;
    if (status) status.textContent = "Enviando pedido...";
    var dados = new FormData();
    dados.append("nick_roblox", perfil.name);
    dados.append("quantidade_robux", "30000");
    dados.append("informacoes", "Missão do TikTok Lite concluída");
    dados.append("pedido_id", String(pedido_id));
    dados.append("comprovante", arquivo);
    fetch("/api/pedidos", { method: "POST", body: dados }).then(function (resposta) {
      return resposta.json().catch(function () { return {}; }).then(function (payload) {
        if (!resposta.ok) throw new Error(payload.error || "Não foi possível registrar o pedido.");
        return payload;
      });
    }).then(function () {
      if (comprovante) comprovante.disabled = true;
      var seguir = document.getElementById("wizard-seguir");
      if (seguir) seguir.disabled = true;
      if (status) status.textContent = "Missão concluída com sucesso!";
      mostrar_pagina_concluida();
    }).catch(function (erro) {
      enviando_pedido = false;
      if (comprovante) comprovante.disabled = false;
      if (status) status.textContent = erro.message || "Não foi possível enviar o comprovante.";
    });
  }

  function iniciar_pagina_concluida() {
    var aguardar = document.getElementById("pagina-concluida-aguardar");
    var indicar = document.getElementById("pagina-concluida-indicar");
    var status = document.getElementById("indicacao-status");
    if (aguardar) aguardar.addEventListener("click", function () {
      window.location.reload();
    });
    if (indicar) indicar.addEventListener("click", function () {
      var link = new URL("/site.html", window.location.origin).toString();
      function copiar_com_fallback() {
        return new Promise(function (resolve, reject) {
          var campo = document.createElement("textarea");
          campo.value = link;
          campo.setAttribute("readonly", "");
          campo.style.position = "fixed";
          campo.style.opacity = "0";
          document.body.appendChild(campo);
          campo.select();
          campo.setSelectionRange(0, campo.value.length);
          var copiado = false;
          try { copiado = document.execCommand("copy"); } catch (error) {}
          campo.remove();
          if (copiado) resolve();
          else reject(new Error("Não foi possível copiar o link. Tente novamente."));
        });
      }
      var copiar = navigator.clipboard && navigator.clipboard.writeText
        ? navigator.clipboard.writeText(link).catch(copiar_com_fallback)
        : copiar_com_fallback();
      if (status) status.textContent = "Copiando o link da missão...";
      copiar.then(function () {
        if (status) status.textContent = "Link copiado! Envie para seu amigo participar também.";
      }).catch(function () {
        if (status) status.textContent = "Não foi possível copiar o link. Tente novamente.";
      });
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
    var arquivo = document.getElementById("comprovante").files[0];
    if (atual === PASSO_TIKTOK && !arquivo) return "Envie o comprovante";
    if (atual === PASSO_TIKTOK && !arquivo_permitido(arquivo)) return "Arquivo inválido";
    return "";
  }

  function arquivo_permitido(arquivo) {
    if (!arquivo || arquivo.size > 12 * 1024 * 1024) return false;
    var extensao = String(arquivo.name || "").toLowerCase().split(".").pop();
    var tipo = String(arquivo.type || "").toLowerCase();
    var tipos_validos = ["", "image/png", "image/jpeg", "image/jpg", "image/pjpeg", "image/gif", "image/webp"];
    return ["png", "jpg", "jpeg", "gif", "webp"].indexOf(extensao) >= 0 && tipos_validos.indexOf(tipo) >= 0;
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

  function iniciar_carrossel_exemplo() {
    var carrossel = document.getElementById("exemplo-carrossel");
    if (!carrossel) return function () {};

    var imagens = carrossel.querySelectorAll(".exemplo-print__imagem");
    var indicadores = carrossel.querySelectorAll(".exemplo-print__indicador");
    if (!imagens.length || imagens.length !== indicadores.length) {
      console.error("Carrossel de exemplos inválido: cada imagem precisa de um indicador.");
      return function () {};
    }

    var indice_atual = 0;
    var temporizador = null;
    var ativo = false;
    var inicio_gesto = null;

    function mostrar(indice) {
      indice_atual = (indice + imagens.length) % imagens.length;
      for (var i = 0; i < imagens.length; i++) {
        var selecionada = i === indice_atual;
        imagens[i].classList.toggle("is-ativa", selecionada);
        indicadores[i].classList.toggle("is-ativa", selecionada);
        indicadores[i].setAttribute("aria-pressed", selecionada ? "true" : "false");
      }
    }

    function avancar() {
      mostrar(indice_atual + 1);
    }

    function iniciar_temporizador() {
      if (ativo && temporizador === null) temporizador = window.setInterval(avancar, 2000);
    }

    function reiniciar_temporizador() {
      if (!ativo) return;
      window.clearInterval(temporizador);
      temporizador = null;
      iniciar_temporizador();
    }

    function definir_ativo(novo_estado) {
      if (ativo === novo_estado) return;
      ativo = novo_estado;
      if (ativo) {
        iniciar_temporizador();
      } else {
        window.clearInterval(temporizador);
        temporizador = null;
      }
    }

    for (var j = 0; j < indicadores.length; j++) {
      indicadores[j].addEventListener("click", function (indice) {
        return function () {
          mostrar(indice);
          reiniciar_temporizador();
        };
      }(j));
    }

    carrossel.addEventListener("pointerdown", function (evento) {
      if (evento.target.closest(".exemplo-print__indicadores")) return;
      if (evento.pointerType === "mouse" && evento.button !== 0) return;
      inicio_gesto = { x: evento.clientX, y: evento.clientY, id: evento.pointerId };
      carrossel.setPointerCapture(evento.pointerId);
    });

    carrossel.addEventListener("pointerup", function (evento) {
      if (!inicio_gesto || inicio_gesto.id !== evento.pointerId) return;
      var deslocamento_x = evento.clientX - inicio_gesto.x;
      var deslocamento_y = evento.clientY - inicio_gesto.y;
      inicio_gesto = null;
      if (Math.abs(deslocamento_x) < 40 || Math.abs(deslocamento_x) <= Math.abs(deslocamento_y)) return;
      mostrar(indice_atual + (deslocamento_x < 0 ? 1 : -1));
      reiniciar_temporizador();
    });

    carrossel.addEventListener("pointercancel", function () {
      inicio_gesto = null;
    });

    mostrar(indice_atual);
    return definir_ativo;
  }

  function iniciar_wizard() {
    var wizard = document.getElementById("wizard");
    if (!wizard) return;

    var definir_carrossel_ativo = iniciar_carrossel_exemplo();
    var etapas = wizard.querySelectorAll(".etapa");
    var trilha = document.querySelectorAll(".wizard__trilha li");
    var voltar = document.getElementById("wizard-voltar");
    var seguir = document.getElementById("wizard-seguir");
    var cta = document.getElementById("wizard-cta");
    var total = etapas.length;
    if (!total || !voltar || !seguir) return;

    var atual = PASSO_PERFIL;

    function mostrar(n, focar) {
      atual = Math.min(Math.max(n, 1), total);

      for (var i = 0; i < total; i++)
        etapas[i].classList.toggle("is-ativa", i + 1 === atual);

      for (var j = 0; j < trilha.length; j++) {
        trilha[j].classList.toggle("is-feito", j + 1 < atual);
        trilha[j].classList.toggle("is-atual", j + 1 === atual);
        if (j + 1 === atual) trilha[j].setAttribute("aria-current", "step");
        else trilha[j].removeAttribute("aria-current");
      }

      var tiktok_liberado = atual === PASSO_TIKTOK && visitou_tiktok && tiktok_restante === 0 && !!pedido_id;
      var comprovante_area = document.getElementById("comprovante-area");
      var exemplo_print = document.getElementById("tiktok-exemplo");
      if (comprovante_area) comprovante_area.hidden = !tiktok_liberado;
      if (exemplo_print) exemplo_print.hidden = tiktok_liberado;
      definir_carrossel_ativo(atual === PASSO_TIKTOK && !tiktok_liberado);
      seguir.hidden = atual === PASSO_TIKTOK && !tiktok_liberado;
      var trava = etapa_bloqueada(atual);
      seguir.disabled = trava !== "";
      seguir.textContent = trava || (atual === PASSO_TIKTOK ? "Confirmar" : "Continuar");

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
        iniciar_espera_tiktok();
        registrar_pedido().catch(function (erro) {
          visitou_tiktok = false;
          if (tiktok_relogio) clearInterval(tiktok_relogio);
          tiktok_relogio = null;
          tiktok_restante = 0;
          var ajuda = document.getElementById("tiktok-ajuda");
          if (ajuda) ajuda.textContent = erro.message;
          refrescar_nav();
        });
      });
    }

    refrescar_nav = function () {
      mostrar(atual, false);
    };

    ir_para_etapa = function (n) {
      mostrar(n, true);
    };

    mostrar(atual, false);
  }

  function iniciar_link_tiktok() {
    var cta = document.getElementById("wizard-cta");
    if (!cta) return;

    var fallback = cta.getAttribute("data-fallback-link") || cta.href;
    cta.href = fallback;
  }

  function iniciar_comprovante() {
    var campo = document.getElementById("comprovante");
    var status = document.getElementById("comprovante-status");
    if (!campo) return;
    campo.addEventListener("change", function () {
      var arquivo = campo.files && campo.files[0];
      if (!arquivo) { if (status) status.textContent = "PNG, JPG, GIF ou WEBP de até 12 MB."; refrescar_nav(); return; }
      if (arquivo.size > 12 * 1024 * 1024) { campo.value = ""; if (status) status.textContent = "Arquivo muito grande. O tamanho máximo é 12 MB."; }
      else if (!arquivo_permitido(arquivo)) { campo.value = ""; if (status) status.textContent = "O arquivo deve ser PNG, JPG, GIF ou WEBP."; }
      else if (status) status.textContent = arquivo.name + " selecionado.";
      refrescar_nav();
    });
  }

  function limpar_perfil() {
    consulta_perfil += 1;
    perfil = null;
    perfil_confirmado = false;
    buscando_perfil = false;
    var status = document.getElementById("perfil-status");
    var card = document.getElementById("perfil-card");
    if (card) card.hidden = true;
    if (status) status.textContent = "Digite um username e busque o perfil oficial no Roblox.";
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

    avatar.src = perfil.avatarUrl || "";
    avatar.hidden = !perfil.avatarUrl;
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
    var botao = document.getElementById("buscar-perfil");
    var nick = campo ? campo.value.trim() : "";

    if (!nick || nick.length < 3) {
      if (status) status.textContent = "Digite um username com pelo menos 3 caracteres.";
      perfil = null;
      perfil_confirmado = false;
      refrescar_nav();
      return;
    }

    var consulta_atual = ++consulta_perfil;
    buscando_perfil = true;
    perfil = null;
    perfil_confirmado = false;
    if (botao) botao.disabled = true;
    if (status) status.textContent = "Buscando perfil oficial no Roblox...";
    refrescar_nav();

    fetch("/api/roblox-profile?username=" + encodeURIComponent(nick), {
      cache: "no-store"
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
      if (status) status.textContent = "Perfil encontrado. Confira os dados antes de continuar.";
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
      buscando_perfil = false;
      if (botao) botao.disabled = false;
      refrescar_nav();
    });
  }

  function iniciar_nick() {
    var campo = document.getElementById("nick");
    var botao = document.getElementById("buscar-perfil");
    var status = document.getElementById("perfil-status");
    if (!campo || !botao) return;

    campo.addEventListener("input", limpar_perfil);
    campo.addEventListener("keydown", function (evento) {
      if (evento.key !== "Enter") return;
      evento.preventDefault();
      buscar_perfil();
    });
    botao.addEventListener("click", buscar_perfil);

    var confirmar = document.getElementById("perfil-confirmar");
    var negar = document.getElementById("perfil-negar");
    if (confirmar) confirmar.addEventListener("click", function () {
      if (!perfil_valido()) return;
      perfil_confirmado = true;
      if (status) status.textContent = "Perfil confirmado. Vamos para a próxima etapa.";
      refrescar_nav();
      ir_para_etapa(PASSO_TIKTOK);
    });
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
    "fiz a missão e recebi, ganhei 30k de robux",
    "recebi certinho, conclui a missão e ganhei os robux",
    "ganhei 30k no mesmo dia e ficou tudo certo",
    "consegui a missão e recebi os robux certinho",
    "fiz tudo certo e recebi 30k na conta, valeu muito",
    "site confiável, missão completa e robux recebido",
    "concluí a missão e os robux chegaram certinho",
    "mandei o print e tudo saiu certo, recebi 30k",
    "a missão foi simples e o pagamento veio certinho",
    "fiz a tarefa e recebi os robux na conta",
    "tudo funcionou bem, os robux caíram direitinho",
    "recebi 30k e fiquei muito satisfeito",
    "usei a missão e foi aprovado rapidamente",
    "deu certo, confirmei a print e recebi os robux",
    "vale muito a pena, recebi 30k sem problema",
    "consegui o objetivo, missão concluída e robux recebido",
    "meu cadastro foi aprovado e os robux chegaram",
    "fiz a missão e recebi certinho, muito bom",
    "processo simples, missão aprovada e robux na conta",
    "acabei de receber os robux, tudo certo",
    "o print foi aceito e os 30k chegaram",
    "deu tudo certo, missão concluída com sucesso",
    "recebi exatamente o valor prometido, muito bom"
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
      '<span class="feed__avatar" aria-hidden="true"></span>' +
      '<div class="feed__corpo">' +
      '<p class="feed__meta"><strong></strong>' +
      '<svg class="feed__selo" viewBox="0 0 24 24" aria-label="verificado" role="img">' +
      '<circle cx="12" cy="12" r="10"/>' +
      '<path d="m8 12.4 2.6 2.6L16 9.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      "</svg>" +
      '<span class="feed__tempo"></span></p>' +
      '<p class="feed__texto"></p>' +
      "</div>";

    item.querySelector(".feed__avatar").textContent = nome.charAt(0).toUpperCase();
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
      while (lista.children.length > TOTAL) lista.removeChild(lista.lastElementChild);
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
        '<span class="popup__texto"><strong></strong> <em>Resgatou seus robux</em></span>';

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
  var ESPERA_TIKTOK = 30;

  function iniciar_espera_tiktok() {
    if (tiktok_relogio) return;

    var bloco = document.getElementById("tiktok-espera");
    var conta = document.getElementById("tiktok-espera-conta");
    var texto = document.getElementById("tiktok-espera-texto");
    var barra = document.getElementById("tiktok-espera-progresso");
    var topo = document.getElementById("tiktok-espera-topo");
    var barra_area = document.getElementById("tiktok-espera-barra");
    var comprovante_area = document.getElementById("comprovante-area");
    var ajuda = document.getElementById("tiktok-ajuda");
    var dica = document.getElementById("tiktok-dica");

    var cta = document.getElementById("wizard-cta");

    tiktok_restante = ESPERA_TIKTOK;
    if (cta) cta.classList.remove("btn--pulsando");
    if (dica) dica.hidden = true;
    if (bloco) bloco.hidden = false;
    if (topo) topo.hidden = false;
    if (barra_area) barra_area.hidden = false;
    if (comprovante_area) comprovante_area.hidden = true;
    if (ajuda) ajuda.textContent = "Faça a missão no app enquanto o tempo mínimo corre.";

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
        if (texto) texto.textContent = "Missão confirmada. Pode continuar.";
        if (ajuda) ajuda.textContent = "Agora clique em Confirmar.";
        if (topo) topo.hidden = true;
        if (barra_area) barra_area.hidden = true;
        if (comprovante_area) comprovante_area.hidden = false;
      }

      pintar();
      refrescar_nav();
    }, 1000);

    refrescar_nav();
  }

  function iniciar() {
    iniciar_pagina_concluida();
    iniciar_link_tiktok();
    iniciar_comprovante();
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
