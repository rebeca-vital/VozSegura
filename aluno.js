
const token = sessionStorage.getItem("token");
const usuario = JSON.parse(sessionStorage.getItem("usuario") || "null");

const API = "";

const form = document.getElementById("formOcorrencia");
const mensagem = document.getElementById("mensagem");
const botaoEnviar = form.querySelector('button[type="submit"]');

const descricao = document.getElementById("descricao");
const categoriaInput = document.getElementById("categoria");
const contador = document.getElementById("contador");

const campoEvidencias = document.getElementById("evidencias");
const listaEvidencias = document.getElementById("listaEvidencias");

const formAcompanhamento = document.getElementById("formAcompanhamento");
const resultado = document.getElementById("resultadoAcompanhamento");

const telaDenuncia = document.getElementById("telaDenuncia");
const telaAcompanhamento = document.getElementById("telaAcompanhamento");

const linkDenuncia = document.getElementById("linkDenuncia");
const linkAcompanhamento = document.getElementById("linkAcompanhamento");
const linkSair = document.getElementById("linkSair");

// NOTIFICAÇÕES

const btnNotificacoes = document.getElementById("btnNotificacoes");
const painelNotificacoes = document.getElementById("painelNotificacoes");
const contadorNotificacoes = document.getElementById("contadorNotificacoes");
const listaNotificacoes = document.getElementById("listaNotificacoes");
const marcarTodasLidas = document.getElementById("marcarTodasLidas");

let intervaloNotificacoes = null;

const categoriasPermitidas = [
    "Bullying",
    "Violência Física",
    "Violência Psicológica",
    "Ameaça",
    "Outros"
];

const extensoesPermitidas = [
    ".jpg", ".jpeg", ".png", ".webp",
    ".pdf",
    ".mp4", ".webm", ".mov",
    ".mp3", ".wav", ".m4a", ".ogg"
];

const LIMITE_ARQUIVOS = 5;
const LIMITE_TAMANHO = 25 * 1024 * 1024;

let arquivosSelecionados = [];

// AUTENTICAÇÃO

if (!token || !usuario || usuario.perfil !== "Aluno") {
    sessionStorage.clear();
    window.location.href = "login.html";
}

// CABEÇALHOS AUTENTICADOS

function cabecalhoAutenticado() {
    return {
        Authorization: `Bearer ${token}`
    };
}

// IDENTIFICAÇÃO DO ALUNO

function preencherIdentificacao() {
    const nome = usuario.nome || "Estudante";

    document.getElementById("alunoNome").textContent = nome;
    document.getElementById("nomeBoasVindas").textContent =
        nome.split(" ")[0];

    const matricula =
        usuario.matricula ||
        usuario.login ||
        "Não informada";

    document.getElementById("alunoMatricula").textContent = matricula;

    const instituicao =
        usuario.instituicao?.nome ||
        usuario.instituicaoNome ||
        usuario.nomeInstituicao ||
        "Instituição de ensino";

    document.getElementById("instituicaoNome").textContent = instituicao;
}

preencherIdentificacao();

// SELEÇÃO DE CATEGORIA

document.querySelectorAll(".tipo").forEach((botao) => {
    botao.addEventListener("click", () => {
        const categoria = botao.dataset.categoria;

        document.querySelectorAll(".tipo").forEach((item) => {
            item.classList.remove("selecionado");
            item.setAttribute("aria-pressed", "false");
        });

        botao.classList.add("selecionado");
        botao.setAttribute("aria-pressed", "true");

        categoriaInput.value = categoria;
    });
});

// CONTADOR DE CARACTERES

descricao.addEventListener("input", () => {
    contador.textContent = `${descricao.value.length}/1000`;
});

// SELEÇÃO DE ARQUIVOS

campoEvidencias.addEventListener("change", () => {
    const novosArquivos = Array.from(campoEvidencias.files);
    const combinados = [...arquivosSelecionados, ...novosArquivos];

    if (combinados.length > LIMITE_ARQUIVOS) {
        mostrarMensagem("Você pode anexar no máximo 5 arquivos.");
        campoEvidencias.value = "";
        return;
    }

    for (const arquivo of novosArquivos) {
        const extensao = "." + arquivo.name.split(".").pop().toLowerCase();

        if (!extensoesPermitidas.includes(extensao)) {
            mostrarMensagem(
                `O arquivo ${arquivo.name} possui um formato não permitido.`
            );
            campoEvidencias.value = "";
            return;
        }

        if (arquivo.size > LIMITE_TAMANHO) {
            mostrarMensagem(
                `O arquivo ${arquivo.name} ultrapassa o limite de 25 MB.`
            );
            campoEvidencias.value = "";
            return;
        }

        if (arquivo.size === 0) {
            mostrarMensagem(`O arquivo ${arquivo.name} está vazio.`);
            campoEvidencias.value = "";
            return;
        }
    }

    arquivosSelecionados = combinados;
    mensagem.textContent = "";

    atualizarListaArquivos();
    atualizarCampoArquivos();
});

function atualizarListaArquivos() {
    listaEvidencias.replaceChildren();

    arquivosSelecionados.forEach((arquivo, indice) => {
        const item = document.createElement("div");
        item.className = "arquivo-selecionado";

        const nome = document.createElement("span");
        nome.textContent = `${arquivo.name} (${formatarTamanho(arquivo.size)})`;

        const remover = document.createElement("button");
        remover.type = "button";
        remover.textContent = "Remover";
        remover.setAttribute("aria-label", `Remover ${arquivo.name}`);

        remover.addEventListener("click", () => {
            arquivosSelecionados.splice(indice, 1);
            atualizarListaArquivos();
            atualizarCampoArquivos();
        });

        item.append(nome, remover);
        listaEvidencias.appendChild(item);
    });
}

function atualizarCampoArquivos() {
    const transferencia = new DataTransfer();

    arquivosSelecionados.forEach((arquivo) => {
        transferencia.items.add(arquivo);
    });

    campoEvidencias.files = transferencia.files;
}

function formatarTamanho(bytes) {
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(0)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// MENSAGENS

function mostrarMensagem(texto, tipo = "erro") {
    mensagem.textContent = texto;
    mensagem.className = `mensagem ${tipo}`;
}

// ENVIAR OCORRÊNCIA

form.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const textoDescricao = descricao.value.trim();
    const categoria = categoriaInput.value;

    mensagem.textContent = "";

    if (!categoria || !categoriasPermitidas.includes(categoria)) {
        mostrarMensagem("Selecione o tipo da ocorrência.");
        return;
    }

    if (!textoDescricao) {
        mostrarMensagem("Descreva o que aconteceu antes de enviar.");
        descricao.focus();
        return;
    }

    if (textoDescricao.length > 1000) {
        mostrarMensagem("A descrição ultrapassa o limite permitido.");
        return;
    }

    if (arquivosSelecionados.length > LIMITE_ARQUIVOS) {
        mostrarMensagem("O limite é de 5 arquivos por ocorrência.");
        return;
    }

    const dadosFormulario = new FormData();

    dadosFormulario.append("descricao", textoDescricao);
    dadosFormulario.append("categoria", categoria);

    arquivosSelecionados.forEach((arquivo) => {
        dadosFormulario.append("evidencias", arquivo);
    });

    botaoEnviar.disabled = true;
    botaoEnviar.textContent = "Enviando ocorrência...";

    try {
        const resposta = await fetch(`${API}/ocorrencias`, {
            method: "POST",
            headers: cabecalhoAutenticado(),
            body: dadosFormulario
        });

        const dados = await resposta.json();

        if (dados.fora_escopo === true) {
            mostrarMensagem(
                dados.mensagem || "A descrição está fora do escopo do sistema."
            );
            return;
        }

        if (!resposta.ok) {
            throw new Error(
                dados.mensagem || "Não foi possível registrar a ocorrência."
            );
        }

        const ocorrencia = dados.ocorrencia;

        if (!ocorrencia || !ocorrencia.protocolo) {
            throw new Error(
                "O servidor não retornou o protocolo da ocorrência."
            );
        }

        mostrarMensagem("", "sucesso");

        const confirmacao = document.createElement("strong");
        confirmacao.textContent =
            dados.mensagem || "Ocorrência registrada com sucesso!";

        const protocolo = document.createElement("p");
        protocolo.textContent = `Protocolo: ${ocorrencia.protocolo}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${ocorrencia.status}`;

        const orientacao = document.createElement("p");
        orientacao.textContent =
            "Guarde seu protocolo para acompanhar a ocorrência.";

        mensagem.append(confirmacao, protocolo, status, orientacao);

        form.reset();

        categoriaInput.value = "";
        arquivosSelecionados = [];

        document.querySelectorAll(".tipo").forEach((item) => {
            item.classList.remove("selecionado");
            item.setAttribute("aria-pressed", "false");
        });

        atualizarListaArquivos();
        atualizarCampoArquivos();

        contador.textContent = "0/1000";

    } catch (erro) {
        console.error("Erro ao enviar ocorrência:", erro);

        mostrarMensagem(
            erro.message || "Não foi possível registrar a ocorrência."
        );

    } finally {
        botaoEnviar.disabled = false;
        botaoEnviar.textContent = "Enviar ocorrência";
    }
});

// CONSULTAR OCORRÊNCIA

formAcompanhamento.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const protocolo = document.getElementById("protocolo").value.trim();

    resultado.style.display = "block";
    resultado.textContent = "Consultando ocorrência...";

    if (!protocolo) {
        resultado.textContent = "Informe o número do protocolo.";
        return;
    }

    try {
        const resposta = await fetch(
            `${API}/ocorrencias/protocolo/${encodeURIComponent(protocolo)}`,
            {
                method: "GET",
                headers: cabecalhoAutenticado()
            }
        );

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(
                dados.mensagem || "Não foi possível localizar a ocorrência."
            );
        }

        resultado.replaceChildren();

        const titulo = document.createElement("div");
        titulo.className = "numero-denuncia";

        const textoTitulo = document.createElement("span");
        textoTitulo.textContent = "Ocorrência";

        const numero = document.createElement("strong");
        numero.id = "numeroProtocolo";
        numero.textContent = dados.protocolo;

        titulo.append(textoTitulo, numero);

        const status = document.createElement("div");
        status.className = "status-ocorrencia";

        const legenda = document.createElement("span");
        legenda.textContent = "Status atual";

        const valorStatus = document.createElement("strong");
        valorStatus.id = "statusDenuncia";
        valorStatus.textContent = dados.status;

        status.append(legenda, valorStatus);

        const orientacao = document.createElement("p");
        orientacao.className = "orientacao-acompanhamento";
        orientacao.textContent =
            "O status apresentado corresponde à última atualização registrada pela gestão escolar.";

        resultado.append(titulo, status, orientacao);

    } catch (erro) {
        console.error("Erro ao consultar ocorrência:", erro);

        resultado.replaceChildren();

        const aviso = document.createElement("strong");
        aviso.textContent = "Não foi possível localizar a ocorrência.";

        const orientacao = document.createElement("p");
        orientacao.textContent =
            erro.message || "Verifique o protocolo e tente novamente.";

        resultado.append(aviso, orientacao);
    }
});

// NOTIFICAÇÕES

function formatarDataNotificacao(data) {
    if (!data) return "";

    const dataConvertida = new Date(data);

    if (Number.isNaN(dataConvertida.getTime())) {
        return "";
    }

    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    }).format(dataConvertida);
}

function atualizarContadorNotificacoes(quantidade) {
    const total = Number(quantidade) || 0;

    contadorNotificacoes.textContent = total > 99 ? "99+" : String(total);
    contadorNotificacoes.hidden = total === 0;
}

function exibirNotificacoes(notificacoes) {
    listaNotificacoes.replaceChildren();

    if (!Array.isArray(notificacoes) || notificacoes.length === 0) {
        const vazio = document.createElement("p");
        vazio.className = "notificacoes-vazias";
        vazio.textContent = "Você não possui notificações.";
        listaNotificacoes.appendChild(vazio);
        return;
    }

    notificacoes.forEach((notificacao) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "item-notificacao";

        if (!notificacao.lida) {
            item.classList.add("nao-lida");
        }

        const conteudo = document.createElement("span");
        conteudo.className = "notificacao-conteudo";

        const titulo = document.createElement("strong");
        titulo.textContent = notificacao.tipo || "Atualização";

        const texto = document.createElement("span");
        texto.textContent = notificacao.mensagem || "Nova notificação.";

        const data = document.createElement("small");
        data.textContent = formatarDataNotificacao(notificacao.createdAt);

        conteudo.append(titulo, texto, data);
        item.appendChild(conteudo);

        item.addEventListener("click", async () => {
            if (!notificacao.lida) {
                await marcarNotificacaoComoLida(notificacao.id);
            }
        });

        listaNotificacoes.appendChild(item);
    });
}

async function carregarNotificacoes() {
    try {
        const resposta = await fetch(`${API}/notificacoes`, {
            method: "GET",
            headers: cabecalhoAutenticado()
        });

        if (!resposta.ok) {
            throw new Error("Não foi possível carregar as notificações.");
        }

        const dados = await resposta.json();

        atualizarContadorNotificacoes(dados.naoLidas);
        exibirNotificacoes(dados.notificacoes);

    } catch (erro) {
        console.error("Erro ao carregar notificações:", erro);

        if (listaNotificacoes.children.length === 0) {
            const aviso = document.createElement("p");
            aviso.className = "notificacoes-vazias";
            aviso.textContent = "Não foi possível carregar as notificações.";
            listaNotificacoes.appendChild(aviso);
        }
    }
}

async function marcarNotificacaoComoLida(id) {
    try {
        const resposta = await fetch(
            `${API}/notificacoes/${id}/lida`,
            {
                method: "PATCH",
                headers: cabecalhoAutenticado()
            }
        );

        if (!resposta.ok) {
            throw new Error("Não foi possível atualizar a notificação.");
        }

        await carregarNotificacoes();

    } catch (erro) {
        console.error("Erro ao marcar notificação como lida:", erro);
    }
}

async function marcarTodasNotificacoesComoLidas() {
    try {
        const resposta = await fetch(`${API}/notificacoes/lidas`, {
            method: "PATCH",
            headers: cabecalhoAutenticado()
        });

        if (!resposta.ok) {
            throw new Error("Não foi possível atualizar as notificações.");
        }

        await carregarNotificacoes();

    } catch (erro) {
        console.error("Erro ao marcar todas como lidas:", erro);
    }
}

// ABRIR E FECHAR O PAINEL

btnNotificacoes.addEventListener("click", () => {
    const estaAberto = !painelNotificacoes.hidden;

    painelNotificacoes.hidden = estaAberto;
    btnNotificacoes.setAttribute("aria-expanded", String(!estaAberto));

    if (!estaAberto) {
        carregarNotificacoes();
    }
});

marcarTodasLidas.addEventListener("click", marcarTodasNotificacoesComoLidas);

document.addEventListener("click", (evento) => {
    const clicouDentro =
        evento.target.closest(".area-notificacoes");

    if (!clicouDentro) {
        painelNotificacoes.hidden = true;
        btnNotificacoes.setAttribute("aria-expanded", "false");
    }
});

// CONSULTA AUTOMÁTICA

carregarNotificacoes();

intervaloNotificacoes = setInterval(() => {
    carregarNotificacoes();
}, 12000);

// NAVEGAÇÃO

function abrirTela(tela) {
    const mostrarDenuncia = tela === "denuncia";

    telaDenuncia.style.display = mostrarDenuncia ? "block" : "none";
    telaAcompanhamento.style.display = mostrarDenuncia ? "none" : "block";

    linkDenuncia.classList.toggle("ativo", mostrarDenuncia);
    linkAcompanhamento.classList.toggle("ativo", !mostrarDenuncia);
}

linkDenuncia.addEventListener("click", (evento) => {
    evento.preventDefault();
    abrirTela("denuncia");
});

linkAcompanhamento.addEventListener("click", (evento) => {
    evento.preventDefault();
    abrirTela("acompanhamento");
});

// SAIR

linkSair.addEventListener("click", (evento) => {
    evento.preventDefault();

    if (intervaloNotificacoes) {
        clearInterval(intervaloNotificacoes);
    }

    sessionStorage.clear();
    window.location.href = "login.html";
});
