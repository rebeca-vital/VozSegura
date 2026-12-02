
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { spawn } = require("child_process");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const multer = require("multer");

const app = express();

const Ocorrencia = require("./models/Ocorrencia");
const Evidencia = require("./models/evidencias");
const Usuario = require("./models/usuario");
const Instituicao = require("./models/instituicao");
const Notificacao = require("./models/notificacao");

require("./models/associacoes");

const { autenticar, permitirPerfil } = require("./middleware/autenticacao");

// CONFIGURAÇÕES GERAIS
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// ARMAZENAMENTO PRIVADO DE EVIDÊNCIAS
const DIRETORIO_EVIDENCIAS = path.join(__dirname, "uploads_privados");

fs.mkdirSync(DIRETORIO_EVIDENCIAS, { recursive: true });

// BLOQUEAR ACESSO PÚBLICO À PASTA DE EVIDÊNCIAS
app.use("/uploads_privados", (req, res) => {
    return res.status(403).json({
        mensagem: "Acesso não autorizado."
    });
});

// ARQUIVOS ESTÁTICOS
app.use(express.static(__dirname));

// CATEGORIAS PERMITIDAS
const categoriasPermitidas = [
    "Bullying",
    "Violência Física",
    "Violência Psicológica",
    "Ameaça",
    "Outros"
];

// TIPOS DE ARQUIVOS ACEITOS
const formatosPermitidos = {
    ".jpg": ["image/jpeg"],
    ".jpeg": ["image/jpeg"],
    ".png": ["image/png"],
    ".webp": ["image/webp"],
    ".pdf": ["application/pdf"],
    ".mp4": ["video/mp4"],
    ".webm": ["video/webm", "audio/webm"],
    ".mov": ["video/quicktime"],
    ".mp3": ["audio/mpeg"],
    ".wav": ["audio/wav", "audio/x-wav"],
    ".m4a": ["audio/mp4", "audio/x-m4a"],
    ".ogg": ["audio/ogg"]
};

// CONFIGURAÇÃO DO MULTER
const armazenamento = multer.diskStorage({
    destination: (req, file, callback) => {
        callback(null, DIRETORIO_EVIDENCIAS);
    },

    filename: (req, file, callback) => {
        const extensao = path.extname(file.originalname).toLowerCase();
        callback(null, crypto.randomUUID() + extensao);
    }
});

const upload = multer({
    storage: armazenamento,
    limits: {
        fileSize: 25 * 1024 * 1024,
        files: 5,
        fields: 10
    },

    fileFilter: (req, file, callback) => {
        const extensao = path.extname(file.originalname).toLowerCase();
        const tiposAceitos = formatosPermitidos[extensao];

        if (!tiposAceitos || !tiposAceitos.includes(file.mimetype)) {
            return callback(new Error("Formato de arquivo não permitido."));
        }

        callback(null, true);
    }
});

// REMOVER ARQUIVOS DO DISCO
async function limparArquivos(arquivos = []) {
    for (const arquivo of arquivos) {
        try {
            await fs.promises.unlink(arquivo.path);
        } catch (erro) {
            if (erro.code !== "ENOENT") {
                console.error("Erro ao remover arquivo:", erro);
            }
        }
    }
}

// TRATAR ERROS DO MULTER
function receberEvidencias(req, res, next) {
    upload.array("evidencias", 5)(req, res, async erro => {
        if (erro) {
            await limparArquivos(req.files || []);

            if (erro instanceof multer.MulterError) {
                const mensagem = erro.code === "LIMIT_FILE_SIZE"
                    ? "Cada arquivo pode ter no máximo 25 MB."
                    : erro.code === "LIMIT_FILE_COUNT"
                        ? "Você pode anexar no máximo 5 arquivos."
                        : "Não foi possível receber os arquivos enviados.";

                return res.status(400).json({ mensagem });
            }

            return res.status(400).json({
                mensagem: erro.message || "Erro ao enviar evidências."
            });
        }

        next();
    });
}

// MACHINE LEARNING
function classificarDescricao(descricao) {
    return new Promise((resolve, reject) => {
        const python = spawn("python", [
            path.join(__dirname, "machine-learning", "prever.py"),
            descricao
        ], {
            env: {
                ...process.env,
                PYTHONIOENCODING: "utf-8"
            }
        });

        let saidaPython = "";
        let erroPython = "";

        python.stdout.setEncoding("utf8");
        python.stderr.setEncoding("utf8");

        python.stdout.on("data", dados => {
            saidaPython += dados;
        });

        python.stderr.on("data", dados => {
            erroPython += dados;
        });

        python.on("error", erro => reject(erro));

        python.on("close", codigo => {
            if (codigo !== 0) {
                return reject(
                    new Error(erroPython || "Erro na execução do Python.")
                );
            }

            try {
                resolve(JSON.parse(saidaPython.trim()));
            } catch (erro) {
                reject(new Error("Resposta inválida do Machine Learning."));
            }
        });
    });
}

// CRIAR NOTIFICAÇÕES PARA A GESTÃO DA INSTITUIÇÃO
async function notificarGestores(ocorrencia) {
    try {
        const gestores = await Usuario.findAll({
            where: {
                instituicaoId: ocorrencia.instituicaoId,
                perfil: "Gestao",
                ativo: true
            },
            attributes: ["id"]
        });

        if (gestores.length === 0) return;

        const notificacoes = gestores.map(gestor => ({
            mensagem: `Uma nova ocorrência foi registrada. Protocolo: ${ocorrencia.protocolo}`,
            tipo: "Nova ocorrência",
            lida: false,
            usuarioId: gestor.id,
            ocorrenciaId: ocorrencia.id,
            instituicaoId: ocorrencia.instituicaoId
        }));

        await Notificacao.bulkCreate(notificacoes);

    } catch (erro) {
        console.error("Erro ao notificar gestores:", erro);
    }
}

// NOTIFICAR O ALUNO SOBRE ALTERAÇÃO DE STATUS
async function notificarAluno(ocorrencia, novoStatus) {
    try {
        await Notificacao.create({
            mensagem: `O status da sua ocorrência ${ocorrencia.protocolo} foi atualizado para: ${novoStatus}.`,
            tipo: "Atualização de ocorrência",
            lida: false,
            usuarioId: ocorrencia.usuarioId,
            ocorrenciaId: ocorrencia.id,
            instituicaoId: ocorrencia.instituicaoId
        });

    } catch (erro) {
        console.error("Erro ao notificar aluno:", erro);
    }
}

// LOGIN
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "login.html"));
});

// LISTAR INSTITUIÇÕES
app.get("/instituicoes", async (req, res) => {
    try {
        const instituicoes = await Instituicao.findAll({
            where: { ativa: true },
            attributes: ["id", "nome", "codigoInep", "municipio", "uf"],
            order: [["nome", "ASC"]]
        });

        res.json(instituicoes);

    } catch (erro) {
        console.error("Erro ao listar instituições:", erro);

        res.status(500).json({
            mensagem: "Erro ao carregar instituições."
        });
    }
});

// LOGIN DE ALUNO E GESTÃO
app.post("/login", async (req, res) => {
    try {
        const { instituicaoId, perfil, senha } = req.body;

        if (!instituicaoId || !perfil || !senha) {
            return res.status(400).json({
                mensagem: "Preencha todos os campos."
            });
        }

        if (!["Aluno", "Gestao"].includes(perfil)) {
            return res.status(400).json({
                mensagem: "Perfil inválido."
            });
        }

        const campoAcesso = perfil === "Aluno" ? "matricula" : "login";
        const identificador = req.body[campoAcesso];

        if (!identificador) {
            return res.status(400).json({
                mensagem: perfil === "Aluno"
                    ? "Informe sua matrícula."
                    : "Informe seu login."
            });
        }

        const usuario = await Usuario.findOne({
            where: {
                instituicaoId,
                perfil,
                [campoAcesso]: identificador,
                ativo: true
            }
        });

        if (!usuario) {
            return res.status(401).json({
                mensagem: "Usuário não encontrado ou acesso inválido."
            });
        }

        const senhaCorreta = await bcrypt.compare(senha, usuario.senha);

        if (!senhaCorreta) {
            return res.status(401).json({
                mensagem: "Senha incorreta."
            });
        }

        const instituicao = await Instituicao.findByPk(
            usuario.instituicaoId,
            { attributes: ["id", "nome", "municipio", "uf"] }
        );

        const dadosUsuario = {
            id: usuario.id,
            nome: usuario.nome,
            perfil: usuario.perfil,
            instituicaoId: usuario.instituicaoId,
            matricula: usuario.matricula,
            login: usuario.login,
            instituicaoNome: instituicao?.nome || "Instituição de ensino"
        };

        const token = jwt.sign(
            dadosUsuario,
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );

        return res.json({
            mensagem: "Login realizado com sucesso.",
            token,
            usuario: dadosUsuario
        });

    } catch (erro) {
        console.error("Erro no login:", erro);

        res.status(500).json({
            mensagem: "Erro ao realizar login."
        });
    }
});

// REGISTRAR OCORRÊNCIA
app.post(
    "/ocorrencias",
    autenticar,
    permitirPerfil("Aluno"),
    receberEvidencias,
    async (req, res) => {
        const arquivos = req.files || [];
        const descricao = req.body?.descricao;
        const categoria = req.body?.categoria;

        if (typeof descricao !== "string" || !descricao.trim()) {
            await limparArquivos(arquivos);

            return res.status(400).json({
                mensagem: "Informe a descrição da denúncia."
            });
        }

        if (descricao.trim().length > 1000) {
            await limparArquivos(arquivos);

            return res.status(400).json({
                mensagem: "A descrição deve ter no máximo 1000 caracteres."
            });
        }

        if (!categoriasPermitidas.includes(categoria)) {
            await limparArquivos(arquivos);

            return res.status(400).json({
                mensagem: "Selecione uma categoria válida."
            });
        }

        try {
            const resultado = await classificarDescricao(descricao.trim());

            if (resultado.fora_escopo === true) {
                await limparArquivos(arquivos);

                return res.status(422).json({
                    fora_escopo: true,
                    mensagem: resultado.mensagem ||
                        "Revise ou complemente a descrição."
                });
            }

            const prioridade = resultado.prioridade;

            if (!["Alta", "Média", "Baixa"].includes(prioridade)) {
                await limparArquivos(arquivos);

                return res.status(500).json({
                    mensagem: "Não foi possível classificar a denúncia."
                });
            }

            const protocolo =
                "VS-" +
                Date.now() +
                "-" +
                crypto.randomBytes(2).toString("hex").toUpperCase();

            const transacao = await Ocorrencia.sequelize.transaction();

            let novaOcorrencia;

            try {
                novaOcorrencia = await Ocorrencia.create({
                    protocolo,
                    descricao: descricao.trim(),
                    categoria,
                    prioridade,
                    status: "Recebida",
                    usuarioId: req.usuario.id,
                    instituicaoId: req.usuario.instituicaoId
                }, {
                    transaction: transacao
                });

                if (arquivos.length > 0) {
                    const registrosEvidencias = arquivos.map(arquivo => ({
                        nomeOriginal: path.basename(arquivo.originalname),
                        nomeArmazenado: arquivo.filename,
                        tipoMime: arquivo.mimetype,
                        tamanho: arquivo.size,
                        caminho: arquivo.filename,
                        ocorrenciaId: novaOcorrencia.id
                    }));

                    await Evidencia.bulkCreate(
                        registrosEvidencias,
                        { transaction: transacao }
                    );
                }

                await transacao.commit();

            } catch (erro) {
                await transacao.rollback();
                await limparArquivos(arquivos);
                throw erro;
            }

            // A NOTIFICAÇÃO NÃO DEVE IMPEDIR O REGISTRO DA OCORRÊNCIA
            await notificarGestores(novaOcorrencia);

            const ocorrenciaCompleta = await Ocorrencia.findByPk(
                novaOcorrencia.id,
                {
                    include: [{
                        model: Evidencia,
                        as: "evidencias",
                        attributes: [
                            "id",
                            "nomeOriginal",
                            "tipoMime",
                            "tamanho"
                        ]
                    }]
                }
            );

            return res.status(201).json({
                mensagem: "Denúncia registrada com sucesso.",
                ocorrencia: ocorrenciaCompleta
            });

        } catch (erro) {
            console.error("Erro ao registrar ocorrência:", erro);

            return res.status(500).json({
                mensagem: "Erro ao processar ou registrar a denúncia."
            });
        }
    }
);

// GESTÃO: CONSULTAR INSTITUIÇÃO
app.get(
    "/gestao/instituicao",
    autenticar,
    permitirPerfil("Gestao"),
    async (req, res) => {
        try {
            const instituicao = await Instituicao.findByPk(
                req.usuario.instituicaoId,
                {
                    attributes: ["id", "nome", "municipio", "uf"]
                }
            );

            if (!instituicao) {
                return res.status(404).json({
                    mensagem: "Instituição não encontrada."
                });
            }

            res.json(instituicao);

        } catch (erro) {
            console.error("Erro ao consultar instituição:", erro);

            res.status(500).json({
                mensagem: "Erro ao carregar os dados da instituição."
            });
        }
    }
);

// GESTÃO: LISTAR OCORRÊNCIAS DA INSTITUIÇÃO
app.get(
    "/ocorrencias",
    autenticar,
    permitirPerfil("Gestao"),
    async (req, res) => {
        try {
            const ocorrencias = await Ocorrencia.findAll({
                where: {
                    instituicaoId: req.usuario.instituicaoId
                },

                include: [
                    {
                        model: Usuario,
                        attributes: ["id", "nome", "matricula"],
                        required: false
                    },
                    {
                        model: Evidencia,
                        as: "evidencias",
                        attributes: [
                            "id",
                            "nomeOriginal",
                            "tipoMime",
                            "tamanho"
                        ],
                        required: false
                    }
                ],

                order: [["id", "DESC"]]
            });

            res.json(ocorrencias);

        } catch (erro) {
            console.error("Erro ao consultar ocorrências:", erro);

            res.status(500).json({
                mensagem: "Erro ao consultar ocorrências."
            });
        }
    }
);

// GESTÃO: ATUALIZAR STATUS
app.patch(
    "/ocorrencias/:id/status",
    autenticar,
    permitirPerfil("Gestao"),
    async (req, res) => {
        try {
            const { status } = req.body;
            const id = Number(req.params.id);

            const statusPermitidos = [
                "Recebida",
                "Em análise",
                "Resolvida"
            ];

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    mensagem: "Identificador de ocorrência inválido."
                });
            }

            if (!statusPermitidos.includes(status)) {
                return res.status(400).json({
                    mensagem: "Status informado é inválido."
                });
            }

            const ocorrencia = await Ocorrencia.findOne({
                where: {
                    id,
                    instituicaoId: req.usuario.instituicaoId
                }
            });

            if (!ocorrencia) {
                return res.status(404).json({
                    mensagem: "Ocorrência não encontrada nesta instituição."
                });
            }

            const statusAnterior = ocorrencia.status;

            ocorrencia.status = status;
            await ocorrencia.save();

            if (statusAnterior !== status) {
                await notificarAluno(ocorrencia, status);
            }

            return res.json({
                mensagem: "Status atualizado com sucesso.",
                ocorrencia
            });

        } catch (erro) {
            console.error("Erro ao atualizar status:", erro);

            res.status(500).json({
                mensagem: "Erro ao atualizar o status da ocorrência."
            });
        }
    }
);

// LISTAR NOTIFICAÇÕES DO USUÁRIO AUTENTICADO
app.get(
    "/notificacoes",
    autenticar,
    async (req, res) => {
        try {
            const notificacoes = await Notificacao.findAll({
                where: {
                    usuarioId: req.usuario.id,
                    instituicaoId: req.usuario.instituicaoId
                },
                order: [["createdAt", "DESC"]],
                limit: 30
            });

            const naoLidas = await Notificacao.count({
                where: {
                    usuarioId: req.usuario.id,
                    instituicaoId: req.usuario.instituicaoId,
                    lida: false
                }
            });

            return res.json({
                notificacoes,
                naoLidas
            });

        } catch (erro) {
            console.error("Erro ao listar notificações:", erro);

            return res.status(500).json({
                mensagem: "Erro ao carregar notificações."
            });
        }
    }
);

// MARCAR UMA NOTIFICAÇÃO COMO LIDA
app.patch(
    "/notificacoes/:id/lida",
    autenticar,
    async (req, res) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    mensagem: "Notificação inválida."
                });
            }

            const notificacao = await Notificacao.findOne({
                where: {
                    id,
                    usuarioId: req.usuario.id,
                    instituicaoId: req.usuario.instituicaoId
                }
            });

            if (!notificacao) {
                return res.status(404).json({
                    mensagem: "Notificação não encontrada."
                });
            }

            notificacao.lida = true;
            await notificacao.save();

            return res.json({
                mensagem: "Notificação marcada como lida."
            });

        } catch (erro) {
            console.error("Erro ao atualizar notificação:", erro);

            return res.status(500).json({
                mensagem: "Erro ao atualizar notificação."
            });
        }
    }
);

// MARCAR TODAS AS NOTIFICAÇÕES COMO LIDAS
app.patch(
    "/notificacoes/lidas",
    autenticar,
    async (req, res) => {
        try {
            await Notificacao.update(
                { lida: true },
                {
                    where: {
                        usuarioId: req.usuario.id,
                        instituicaoId: req.usuario.instituicaoId,
                        lida: false
                    }
                }
            );

            return res.json({
                mensagem: "Notificações marcadas como lidas."
            });

        } catch (erro) {
            console.error("Erro ao marcar notificações:", erro);

            return res.status(500).json({
                mensagem: "Erro ao atualizar notificações."
            });
        }
    }
);

// CONSULTAR EVIDÊNCIA COM AUTORIZAÇÃO
app.get(
    "/evidencias/:id",
    autenticar,
    async (req, res) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    mensagem: "Identificador de evidência inválido."
                });
            }

            if (!["Aluno", "Gestao"].includes(req.usuario.perfil)) {
                return res.status(403).json({
                    mensagem: "Perfil sem autorização."
                });
            }

            const evidencia = await Evidencia.findByPk(id, {
                include: [{
                    model: Ocorrencia,
                    as: "ocorrencia",
                    attributes: ["id", "usuarioId", "instituicaoId"]
                }]
            });

            if (!evidencia || !evidencia.ocorrencia) {
                return res.status(404).json({
                    mensagem: "Evidência não encontrada."
                });
            }

            const ocorrencia = evidencia.ocorrencia;

            if (
                Number(ocorrencia.instituicaoId) !==
                Number(req.usuario.instituicaoId)
            ) {
                return res.status(403).json({
                    mensagem: "Você não tem acesso a esta evidência."
                });
            }

            if (
                req.usuario.perfil === "Aluno" &&
                Number(ocorrencia.usuarioId) !== Number(req.usuario.id)
            ) {
                return res.status(403).json({
                    mensagem: "Você não tem acesso a esta evidência."
                });
            }

            const nomeArquivo = path.basename(evidencia.nomeArmazenado);
            const caminhoArquivo = path.join(
                DIRETORIO_EVIDENCIAS,
                nomeArquivo
            );

            if (!fs.existsSync(caminhoArquivo)) {
                return res.status(404).json({
                    mensagem: "Arquivo não encontrado no armazenamento."
                });
            }

            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Content-Type", evidencia.tipoMime);
            res.setHeader(
                "Content-Disposition",
                `inline; filename*=UTF-8''${encodeURIComponent(evidencia.nomeOriginal)}`
            );

            return res.sendFile(caminhoArquivo);

        } catch (erro) {
            console.error("Erro ao consultar evidência:", erro);

            res.status(500).json({
                mensagem: "Erro ao abrir a evidência."
            });
        }
    }
);

// CONSULTAR PROTOCOLO
app.get(
    "/ocorrencias/protocolo/:protocolo",
    autenticar,
    async (req, res) => {
        try {
            if (!["Aluno", "Gestao"].includes(req.usuario.perfil)) {
                return res.status(403).json({
                    mensagem: "Perfil sem autorização."
                });
            }

            const ocorrencia = await Ocorrencia.findOne({
                where: {
                    protocolo: req.params.protocolo,
                    instituicaoId: req.usuario.instituicaoId
                },

                include: [{
                    model: Evidencia,
                    as: "evidencias",
                    attributes: [
                        "id",
                        "nomeOriginal",
                        "tipoMime",
                        "tamanho"
                    ],
                    required: false
                }]
            });

            if (!ocorrencia) {
                return res.status(404).json({
                    mensagem: "Ocorrência não encontrada."
                });
            }

            if (
                req.usuario.perfil === "Aluno" &&
                Number(ocorrencia.usuarioId) !== Number(req.usuario.id)
            ) {
                return res.status(403).json({
                    mensagem: "Você não tem acesso a esta ocorrência."
                });
            }

            return res.json(ocorrencia);

        } catch (erro) {
            console.error("Erro ao consultar protocolo:", erro);

            res.status(500).json({
                mensagem: "Erro ao consultar protocolo."
            });
        }
    }
);

// TRATAMENTO DE ERROS NÃO CAPTURADOS NAS ROTAS
app.use((erro, req, res, next) => {
    console.error("Erro não tratado:", erro);

    if (res.headersSent) {
        return next(erro);
    }

    res.status(500).json({
        mensagem: "Ocorreu um erro interno no servidor."
    });
});

// INICIAR SERVIDOR
const PORTA = 3001;

app.listen(PORTA, () => {
    console.log(`Servidor VozSegura rodando na porta ${PORTA}.`);
});
