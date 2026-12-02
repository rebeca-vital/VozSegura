
const Instituicao = require("./instituicao");
const Usuario = require("./usuario");
const Ocorrencia = require("./Ocorrencia");
const Evidencia = require("./evidencias");
const Notificacao = require("./notificacao");

// INSTITUIÇÃO E USUÁRIOS
Instituicao.hasMany(Usuario, { foreignKey: "instituicaoId" });
Usuario.belongsTo(Instituicao, { foreignKey: "instituicaoId" });

// INSTITUIÇÃO E OCORRÊNCIAS
Instituicao.hasMany(Ocorrencia, { foreignKey: "instituicaoId" });
Ocorrencia.belongsTo(Instituicao, { foreignKey: "instituicaoId" });

// USUÁRIOS E OCORRÊNCIAS
Usuario.hasMany(Ocorrencia, { foreignKey: "usuarioId" });
Ocorrencia.belongsTo(Usuario, { foreignKey: "usuarioId" });

// OCORRÊNCIAS E EVIDÊNCIAS
Ocorrencia.hasMany(Evidencia, {
    foreignKey: "ocorrenciaId",
    as: "evidencias",
    onDelete: "RESTRICT"
});

Evidencia.belongsTo(Ocorrencia, {
    foreignKey: "ocorrenciaId",
    as: "ocorrencia",
    onDelete: "RESTRICT"
});

// USUÁRIOS E NOTIFICAÇÕES
Usuario.hasMany(Notificacao, { foreignKey: "usuarioId" });
Notificacao.belongsTo(Usuario, { foreignKey: "usuarioId" });

// OCORRÊNCIAS E NOTIFICAÇÕES
Ocorrencia.hasMany(Notificacao, { foreignKey: "ocorrenciaId" });
Notificacao.belongsTo(Ocorrencia, { foreignKey: "ocorrenciaId" });

// INSTITUIÇÃO E NOTIFICAÇÕES
Instituicao.hasMany(Notificacao, { foreignKey: "instituicaoId" });
Notificacao.belongsTo(Instituicao, { foreignKey: "instituicaoId" });

module.exports = {
    Instituicao,
    Usuario,
    Ocorrencia,
    Evidencia,
    Notificacao
};
