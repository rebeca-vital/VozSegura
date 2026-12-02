
const { DataTypes } = require("sequelize");
const sequelize = require("../database");

const Notificacao = sequelize.define("Notificacao", {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },

    mensagem: {
        type: DataTypes.STRING(255),
        allowNull: false
    },

    tipo: {
        type: DataTypes.STRING(50),
        allowNull: false
    },

    lida: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    },

    usuarioId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    ocorrenciaId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },

    instituicaoId: {
        type: DataTypes.INTEGER,
        allowNull: false
    }
}, {
    tableName: "notificacao",
    freezeTableName: true
});

module.exports = Notificacao;
