const token = sessionStorage.getItem("token");
const usuario = JSON.parse(sessionStorage.getItem("usuario") || "null");

const nomeInstituicao = document.getElementById("nomeInstituicao");
const nomeGestor = document.getElementById("nomeGestor");

let ocorrencias = [];
let instituicao = null;
let graficoPrioridade = null;
let graficoMensal = null;
let denunciaSelecionada = null;
let intervaloNotificacoes = null;
let intervaloOcorrencias = null;
let carregandoOcorrencias = false;
let carregandoNotificacoes = false;
let notificacoes = [];
let urlsEvidenciasAbertas = [];

if (!token || !usuario || usuario.perfil !== "Gestao") {
    sessionStorage.clear();
    window.location.href = "login.html";
}

function criarElemento(tag, texto, classe) {
    const elemento = document.createElement(tag);
    if (texto !== undefined && texto !== null) elemento.textContent = texto;
    if (classe) elemento.className = classe;
    return elemento;
}

function formatarData(data) {
    if (!data) return "—";
    const valor = new Date(data);
    return Number.isNaN(valor.getTime()) ? "—" : valor.toLocaleDateString("pt-BR");
}

function formatarDataHora(data) {
    if (!data) return "";
    const valor = new Date(data);
    if (Number.isNaN(valor.getTime())) return "";
    return valor.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatarDataNotificacao(data) {
    if (!data) return "";

    const valor = new Date(data);

    if (Number.isNaN(valor.getTime())) return "";

    return valor.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function classeStatus(status) {
    if (status === "Resolvida") return "status status-resolvida";
    if (status === "Em análise") return "status status-analise";
    return "status status-recebida";
}

function classePrioridade(prioridade) {
    if (prioridade === "Alta") return "prioridade prioridade-alta";
    if (prioridade === "Média") return "prioridade prioridade-media";
    return "prioridade prioridade-baixa";
}

function criarEtiqueta(texto, classe) {
    return criarElemento("span", texto || "—", classe);
}

function adicionarCelula(linha, conteudo) {
    const celula = document.createElement("td");
    if (conteudo instanceof Node) celula.appendChild(conteudo);
    else celula.textContent = conteudo ?? "—";
    linha.appendChild(celula);
    return celula;
}

function mostrarMensagem(elementoId, mostrar) {
    const elemento = document.getElementById(elementoId);
    if (elemento) elemento.hidden = !mostrar;
}

function obterClassificacoes(ocorrencia) {
    let classificacoes =
        ocorrencia.classificacoes ??
        ocorrencia.classificacao ??
        ocorrencia.categorias ??
        ocorrencia.categoria ??
        [];

    if (typeof classificacoes === "string") {
        try {
            const resultado = JSON.parse(classificacoes);
            classificacoes = Array.isArray(resultado) ? resultado : [classificacoes];
        } catch {
            classificacoes = [classificacoes];
        }
    }

    if (!Array.isArray(classificacoes)) {
        classificacoes = classificacoes ? [classificacoes] : [];
    }

    return classificacoes.map(item => {
        if (typeof item === "string") return item;
        return item?.nome || item?.descricao || item?.classificacao || "";
    }).filter(Boolean);
}

function obterPrioridade(prioridade) {
    return { Alta: 1, "Média": 2, Baixa: 3 }[prioridade] || 4;
}

function ordenarOcorrencias(lista) {
    return [...lista].sort((a, b) => {
        const diferenca = obterPrioridade(a.prioridade) - obterPrioridade(b.prioridade);
        if (diferenca !== 0) return diferenca;
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
    });
}

function criarListaClassificacoes(ocorrencia) {
    const container = criarElemento("div", undefined, "lista-classificacoes");
    const classificacoes = obterClassificacoes(ocorrencia);

    if (!classificacoes.length) {
        container.appendChild(criarElemento("span", "Não informada", "texto-sem-classificacao"));
        return container;
    }

    classificacoes.forEach(item => {
        container.appendChild(criarElemento("span", item, "etiqueta-classificacao"));
    });

    return container;
}

/* NAVEGAÇÃO */

function abrirTela(nomeTela) {
    document.querySelectorAll(".view").forEach(tela => {
        tela.classList.toggle("ativa", tela.dataset.page === nomeTela);
    });

    document.querySelectorAll(".menu-item[data-view]").forEach(botao => {
        botao.classList.toggle("ativo", botao.dataset.view === nomeTela);
    });

    document.getElementById("sidebar").classList.remove("aberta");

    if (nomeTela === "relatorios") setTimeout(atualizarGraficos, 100);
}

document.querySelectorAll(".menu-item[data-view]").forEach(botao => {
    botao.addEventListener("click", () => abrirTela(botao.dataset.view));
});

document.querySelectorAll("[data-ir]").forEach(botao => {
    botao.addEventListener("click", () => abrirTela(botao.dataset.ir));
});

document.getElementById("btnMenuMobile").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("aberta");
});

document.getElementById("btnSair").addEventListener("click", () => {
    if (intervaloNotificacoes) clearInterval(intervaloNotificacoes);
    if (intervaloOcorrencias) clearInterval(intervaloOcorrencias);

    urlsEvidenciasAbertas.forEach(url => URL.revokeObjectURL(url));
    urlsEvidenciasAbertas = [];

    sessionStorage.clear();
    window.location.href = "login.html";
});

/* NOTIFICAÇÕES - MESMO FUNCIONAMENTO DA TELA DO ALUNO */

const btnNotificacoes = document.getElementById("btnNotificacoes");
const painelNotificacoes = document.getElementById("painelNotificacoes");
const contadorNotificacoes = document.getElementById("contadorNotificacoes");
const listaNotificacoes = document.getElementById("listaNotificacoes");
const marcarTodasLidas = document.getElementById("marcarTodasLidas");

function atualizarContadorNotificacoes(quantidade) {
    const total = Number(quantidade) || 0;

    contadorNotificacoes.textContent = total > 99 ? "99+" : String(total);
    contadorNotificacoes.hidden = total === 0;
}

function exibirNotificacoes(lista) {
    listaNotificacoes.replaceChildren();

    if (!lista.length) {
        listaNotificacoes.appendChild(
            criarElemento("p", "Você não possui notificações.", "notificacoes-vazias")
        );
        return;
    }

    lista.forEach(notificacao => {
        const item = criarElemento(
            "button",
            undefined,
            notificacao.lida
                ? "item-notificacao"
                : "item-notificacao nao-lida"
        );

        item.type = "button";

        const conteudo = criarElemento("div", undefined, "notificacao-conteudo");

        conteudo.appendChild(
            criarElemento("strong", notificacao.tipo || "Atualização")
        );

        conteudo.appendChild(
            criarElemento("span", notificacao.mensagem || "Nova notificação.")
        );

        conteudo.appendChild(
            criarElemento("small", formatarDataNotificacao(notificacao.createdAt))
        );

        item.appendChild(conteudo);

        if (!notificacao.lida) {
            item.addEventListener("click", () => {
                marcarNotificacaoComoLida(notificacao.id);
            });
        }

        listaNotificacoes.appendChild(item);
    });
}

async function carregarNotificacoes() {
    if (carregandoNotificacoes) return;

    carregandoNotificacoes = true;

    try {
        const resposta = await fetch("/notificacoes", {
            headers: { Authorization: `Bearer ${token}` }
        });

        if (!resposta.ok) {
            throw new Error("Não foi possível carregar as notificações.");
        }

        const dados = await resposta.json();

        notificacoes = Array.isArray(dados.notificacoes)
            ? dados.notificacoes
            : [];

        atualizarContadorNotificacoes(dados.naoLidas);
        exibirNotificacoes(notificacoes);

    } catch (erro) {
        console.error("Erro ao carregar notificações:", erro);

    } finally {
        carregandoNotificacoes = false;
    }
}

async function marcarNotificacaoComoLida(id) {
    try {
        const resposta = await fetch(`/notificacoes/${id}/lida`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` }
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.mensagem || "Não foi possível marcar como lida.");
        }

        await carregarNotificacoes();

    } catch (erro) {
        console.error("Erro ao marcar notificação como lida:", erro);
    }
}

async function marcarTodasComoLidas() {
    if (marcarTodasLidas.disabled) return;

    marcarTodasLidas.disabled = true;
    marcarTodasLidas.textContent = "Atualizando...";

    try {
        const resposta = await fetch("/notificacoes/lidas", {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` }
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.mensagem || "Não foi possível atualizar as notificações.");
        }

        await carregarNotificacoes();

    } catch (erro) {
        console.error("Erro ao marcar todas como lidas:", erro);

    } finally {
        marcarTodasLidas.disabled = false;
        marcarTodasLidas.textContent = "Marcar todas como lidas";
    }
}

btnNotificacoes.addEventListener("click", evento => {
    evento.stopPropagation();

    const aberto = !painelNotificacoes.hidden;

    painelNotificacoes.hidden = aberto;
    btnNotificacoes.setAttribute("aria-expanded", String(!aberto));

    if (!aberto) carregarNotificacoes();
});

marcarTodasLidas.addEventListener("click", marcarTodasComoLidas);

document.addEventListener("click", evento => {
    const area = document.querySelector(".area-notificacoes");

    if (area && !area.contains(evento.target)) {
        painelNotificacoes.hidden = true;
        btnNotificacoes.setAttribute("aria-expanded", "false");
    }
});

/* BACKEND */

async function carregarInstituicao() {
    const resposta = await fetch("/gestao/instituicao", {
        headers: { Authorization: `Bearer ${token}` }
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
        throw new Error(dados.mensagem || "Não foi possível carregar a instituição.");
    }

    instituicao = dados;
    nomeInstituicao.textContent = dados.nome || "Instituição";
    nomeGestor.textContent = usuario.nome || "Gestor(a)";

    document.getElementById("configNome").textContent = usuario.nome || "—";
    document.getElementById("configInstituicao").textContent = dados.nome || "—";
    document.getElementById("configMunicipio").textContent =
        [dados.municipio, dados.uf].filter(Boolean).join(" - ") || "—";
}

async function carregarOcorrencias() {
    if (carregandoOcorrencias) return;

    carregandoOcorrencias = true;

    try {
        const resposta = await fetch("/ocorrencias", {
            headers: { Authorization: `Bearer ${token}` }
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.mensagem || "Não foi possível carregar as denúncias.");
        }

        ocorrencias = Array.isArray(dados) ? dados : [];

        atualizarPainel();
        renderizarDenuncias();
        atualizarRelatorios();

        if (denunciaSelecionada) {
            const atualizada = ocorrencias.find(
                item => String(item.id) === String(denunciaSelecionada.id)
            );

            if (atualizada) denunciaSelecionada = atualizada;
        }

    } finally {
        carregandoOcorrencias = false;
    }
}

/* PAINEL INICIAL */

function atualizarPainel() {
    const recebidas = ocorrencias.filter(item => item.status === "Recebida").length;
    const emAnalise = ocorrencias.filter(item => item.status === "Em análise").length;
    const resolvidas = ocorrencias.filter(item => item.status === "Resolvida").length;

    const prioridadeAlta = ocorrencias.filter(
        item => item.prioridade === "Alta" && item.status !== "Resolvida"
    ).length;

    document.getElementById("totalOcorrencias").textContent = ocorrencias.length;
    document.getElementById("totalRecebidas").textContent = recebidas;
    document.getElementById("totalAnalise").textContent = emAnalise;
    document.getElementById("totalResolvidas").textContent = resolvidas;
    document.getElementById("totalPrioridadeAlta").textContent = prioridadeAlta;
    document.getElementById("totalPendencias").textContent = "—";

    const recentes = ordenarOcorrencias(ocorrencias).slice(0, 5);
    const tabela = document.getElementById("tabelaRecentes");

    tabela.replaceChildren();

    recentes.forEach(ocorrencia => {
        const linha = document.createElement("tr");

        adicionarCelula(linha, ocorrencia.protocolo);
        adicionarCelula(linha, criarListaClassificacoes(ocorrencia));
        adicionarCelula(
            linha,
            criarEtiqueta(ocorrencia.prioridade, classePrioridade(ocorrencia.prioridade))
        );
        adicionarCelula(
            linha,
            criarEtiqueta(ocorrencia.status, classeStatus(ocorrencia.status))
        );
        adicionarCelula(linha, formatarData(ocorrencia.createdAt));

        tabela.appendChild(linha);
    });

    mostrarMensagem("vazioRecentes", recentes.length === 0);
}

/* DENÚNCIAS */

function renderizarDenuncias() {
    const filtroStatus = document.getElementById("filtroStatusDenuncia").value;
    const filtroPrioridade = document.getElementById("filtroPrioridade").value;

    const filtradas = ordenarOcorrencias(ocorrencias).filter(ocorrencia =>
        (!filtroStatus || ocorrencia.status === filtroStatus) &&
        (!filtroPrioridade || ocorrencia.prioridade === filtroPrioridade)
    );

    const tabela = document.getElementById("tabelaDenuncias");

    tabela.replaceChildren();

    filtradas.forEach(ocorrencia => {
        const linha = document.createElement("tr");

        adicionarCelula(linha, ocorrencia.protocolo);
        adicionarCelula(linha, criarListaClassificacoes(ocorrencia));
        adicionarCelula(
            linha,
            criarEtiqueta(ocorrencia.prioridade, classePrioridade(ocorrencia.prioridade))
        );
        adicionarCelula(
            linha,
            criarEtiqueta(ocorrencia.status, classeStatus(ocorrencia.status))
        );
        adicionarCelula(linha, formatarData(ocorrencia.createdAt));

        const botao = criarElemento("button", "Ver denúncia", "botao-detalhes");
        botao.type = "button";
        botao.addEventListener("click", () => abrirDetalhesDenuncia(ocorrencia.id));

        adicionarCelula(linha, botao);
        tabela.appendChild(linha);
    });

    mostrarMensagem("vazioDenuncias", filtradas.length === 0);
}

document.getElementById("filtroStatusDenuncia").addEventListener("change", renderizarDenuncias);
document.getElementById("filtroPrioridade").addEventListener("change", renderizarDenuncias);

/* DETALHES */

function abrirDetalhesDenuncia(id) {
    const ocorrencia = ocorrencias.find(item => String(item.id) === String(id));

    if (!ocorrencia) {
        console.error("Não foi possível localizar esta denúncia.");
        return;
    }

    denunciaSelecionada = ocorrencia;

    const aluno = ocorrencia.Usuario || ocorrencia.usuario || {};

    document.getElementById("modalAluno").textContent = aluno.nome || "Não informado";
    document.getElementById("modalMatricula").textContent = aluno.matricula || "Não informada";

    document.getElementById("modalProtocolo").textContent =
        ocorrencia.protocolo || "Protocolo não informado";

    document.getElementById("modalPrioridade").replaceChildren(
        criarEtiqueta(ocorrencia.prioridade, classePrioridade(ocorrencia.prioridade))
    );

    document.getElementById("modalStatus").replaceChildren(
        criarEtiqueta(ocorrencia.status, classeStatus(ocorrencia.status))
    );

    document.getElementById("modalData").textContent = formatarData(ocorrencia.createdAt);

    document.getElementById("modalClassificacoes").replaceChildren(
        criarListaClassificacoes(ocorrencia)
    );

    document.getElementById("modalDescricao").textContent =
        ocorrencia.descricao || "Relato não disponível.";

    document.getElementById("modalNovoStatus").value = ocorrencia.status || "Recebida";

    renderizarEvidencias(ocorrencia);

    document.getElementById("modalDenuncia").hidden = false;
    document.body.style.overflow = "hidden";
}

function fecharDetalhesDenuncia() {
    document.getElementById("modalDenuncia").hidden = true;
    document.body.style.overflow = "";
    denunciaSelecionada = null;
}

document.getElementById("fecharModalDenuncia").addEventListener("click", fecharDetalhesDenuncia);

document.getElementById("modalDenuncia").addEventListener("click", evento => {
    if (evento.target.id === "modalDenuncia") fecharDetalhesDenuncia();
});

document.addEventListener("keydown", evento => {
    if (evento.key === "Escape" && !document.getElementById("modalDenuncia").hidden) {
        fecharDetalhesDenuncia();
    }
});

/* EVIDÊNCIAS */

async function abrirEvidencia(evidencia, botao) {
    if (!evidencia || !evidencia.id) {
        console.error("Evidência sem identificador:", evidencia);
        return;
    }

    const textoOriginal = botao.textContent;

    botao.disabled = true;
    botao.textContent = "Abrindo arquivo...";

    const novaAba = window.open("about:blank", "_blank");

    try {
        const resposta = await fetch(`/evidencias/${evidencia.id}`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` }
        });

        if (!resposta.ok) {
            let mensagem = "Não foi possível abrir esta evidência.";

            try {
                const dados = await resposta.json();
                mensagem = dados.mensagem || mensagem;
            } catch {}

            throw new Error(mensagem);
        }

        const arquivo = await resposta.blob();
        const url = URL.createObjectURL(arquivo);

        urlsEvidenciasAbertas.push(url);

        if (novaAba && !novaAba.closed) {
            novaAba.location.href = url;
        } else {
            const link = document.createElement("a");
            link.href = url;
            link.download = "evidencia";

            document.body.appendChild(link);
            link.click();
            link.remove();
        }

        setTimeout(() => {
            URL.revokeObjectURL(url);
            urlsEvidenciasAbertas = urlsEvidenciasAbertas.filter(item => item !== url);
        }, 120000);

    } catch (erro) {
        if (novaAba && !novaAba.closed) novaAba.close();

        console.error("Erro ao abrir evidência:", erro);

        const aviso = criarElemento(
            "span",
            "Não foi possível abrir o arquivo. Tente novamente.",
            "erro-evidencia"
        );

        botao.insertAdjacentElement("afterend", aviso);
        setTimeout(() => aviso.remove(), 5000);

    } finally {
        botao.disabled = false;
        botao.textContent = textoOriginal;
    }
}

function renderizarEvidencias(ocorrencia) {
    const container = document.getElementById("modalEvidencias");

    container.replaceChildren();

    const evidencias = Array.isArray(ocorrencia.evidencias)
        ? ocorrencia.evidencias
        : [];

    if (!evidencias.length) {
        container.appendChild(criarElemento("p", "Nenhuma evidência anexada."));
        return;
    }

    evidencias.forEach(evidencia => {
        const item = criarElemento("div", undefined, "evidencia-item");

        item.appendChild(
            criarElemento("span", "Evidência anexada", "evidencia-nome")
        );

        const botao = criarElemento("button", "Visualizar arquivo", "botao-evidencia");
        botao.type = "button";
        botao.addEventListener("click", () => abrirEvidencia(evidencia, botao));

        item.appendChild(botao);
        container.appendChild(item);
    });
}

/* ATUALIZAÇÃO DE STATUS */

document.getElementById("btnSalvarStatus").addEventListener("click", async () => {
    if (!denunciaSelecionada) return;

    const novoStatus = document.getElementById("modalNovoStatus").value;

    await atualizarStatus(denunciaSelecionada.id, novoStatus);
});

async function atualizarStatus(id, novoStatus) {
    const ocorrencia = ocorrencias.find(item => String(item.id) === String(id));

    if (!ocorrencia || novoStatus === ocorrencia.status) return;

    const botao = document.getElementById("btnSalvarStatus");

    botao.disabled = true;
    botao.textContent = "Salvando...";

    try {
        const resposta = await fetch(`/ocorrencias/${id}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ status: novoStatus })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.mensagem || "Não foi possível atualizar o status.");
        }

        fecharDetalhesDenuncia();

        await carregarOcorrencias();
        await carregarNotificacoes();

    } catch (erro) {
        console.error("Erro ao atualizar status:", erro);

    } finally {
        botao.disabled = false;
        botao.textContent = "Salvar alteração";
    }
}

/* RELATÓRIOS */

function atualizarRelatorios() {
    const alta = ocorrencias.filter(item => item.prioridade === "Alta").length;
    const media = ocorrencias.filter(item => item.prioridade === "Média").length;
    const baixa = ocorrencias.filter(item => item.prioridade === "Baixa").length;

    document.getElementById("relTotal").textContent = ocorrencias.length;
    document.getElementById("relAlta").textContent = alta;
    document.getElementById("relMedia").textContent = media;
    document.getElementById("relBaixa").textContent = baixa;

    atualizarGraficos();
}

function atualizarGraficos() {
    if (typeof Chart === "undefined") return;

    const elementoPrioridade = document.getElementById("graficoPrioridade");
    const elementoMensal = document.getElementById("graficoMensal");

    if (!elementoPrioridade || !elementoMensal) return;

    const alta = ocorrencias.filter(item => item.prioridade === "Alta").length;
    const media = ocorrencias.filter(item => item.prioridade === "Média").length;
    const baixa = ocorrencias.filter(item => item.prioridade === "Baixa").length;

    if (graficoPrioridade) graficoPrioridade.destroy();

    graficoPrioridade = new Chart(elementoPrioridade, {
        type: "doughnut",
        data: {
            labels: ["Alta", "Média", "Baixa"],
            datasets: [{
                data: [alta, media, baixa],
                backgroundColor: ["#E05252", "#F2B84B", "#36A875"],
                borderWidth: 2,
                borderColor: "#FFFFFF"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        padding: 18,
                        usePointStyle: true,
                        font: { size: 13 }
                    }
                }
            }
        }
    });

    const meses = [];
    const quantidades = [];
    const hoje = new Date();

    for (let i = 5; i >= 0; i--) {
        const data = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);

        meses.push(data.toLocaleDateString("pt-BR", { month: "short" }));

        const quantidade = ocorrencias.filter(item => {
            if (!item.createdAt) return false;

            const dataOcorrencia = new Date(item.createdAt);

            return dataOcorrencia.getMonth() === data.getMonth() &&
                dataOcorrencia.getFullYear() === data.getFullYear();
        }).length;

        quantidades.push(quantidade);
    }

    if (graficoMensal) graficoMensal.destroy();

    graficoMensal = new Chart(elementoMensal, {
        type: "bar",
        data: {
            labels: meses,
            datasets: [{
                label: "Denúncias",
                data: quantidades,
                backgroundColor: "#FF5500",
                borderRadius: 6,
                maxBarThickness: 42
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0 }
                }
            }
        }
    });
}

/* INICIALIZAÇÃO */

async function iniciarPainel() {
    try {
        await carregarInstituicao();
        await carregarOcorrencias();
        await carregarNotificacoes();

        intervaloNotificacoes = setInterval(carregarNotificacoes, 12000);

        intervaloOcorrencias = setInterval(async () => {
            try {
                await carregarOcorrencias();
            } catch (erro) {
                console.error("Erro na atualização automática das denúncias:", erro);
            }
        }, 12000);

    } catch (erro) {
        console.error("Erro ao iniciar painel:", erro);

        alert(
            erro.message ||
            "Não foi possível carregar o painel. Verifique sua conexão com o servidor."
        );
    }
}

iniciarPainel();