
const { DataTypes } = require("sequelize");
const sequelize = require("../database");

const Evidencia = sequelize.define("Evidencia", {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    nomeOriginal: {
        type: DataTypes.STRING(255),
        allowNull: false
    },
    nomeArmazenado: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true
    },
    tipoMime: {
        type: DataTypes.STRING(100),
        allowNull: false
    },
    tamanho: {
        type: DataTypes.BIGINT,
        allowNull: false
    },
    caminho: {
        type: DataTypes.STRING(500),
        allowNull: false
    },
    ocorrenciaId: {
        type: DataTypes.INTEGER,
        allowNull: false
    }
}, {
    tableName: "evidencia",
    freezeTableName: true
});

module.exports = Evidencia;
