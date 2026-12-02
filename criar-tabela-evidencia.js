const sequelize = require("./database");

async function criarTabela() {
    try {
        await sequelize.query(`
            CREATE TABLE evidencia (
                id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                nomeOriginal VARCHAR(255) NOT NULL,
                nomeArmazenado VARCHAR(255) NOT NULL UNIQUE,
                tipoMime VARCHAR(100) NOT NULL,
                tamanho BIGINT NOT NULL,
                caminho VARCHAR(500) NOT NULL,
                ocorrenciaId INT NOT NULL,
                createdAt DATETIME NOT NULL,
                updatedAt DATETIME NOT NULL,
                INDEX idx_evidencia_ocorrencia (ocorrenciaId),
                CONSTRAINT fk_evidencia_ocorrencia
                    FOREIGN KEY (ocorrenciaId)
                    REFERENCES ocorrencia(id)
                    ON DELETE RESTRICT
                    ON UPDATE CASCADE
            ) ENGINE=InnoDB;
        `);

        console.log("Tabela evidencia criada com sucesso!");
    } catch (erro) {
        console.error("Erro ao criar tabela:", erro.message);
        process.exitCode = 1;
    } finally {
        await sequelize.close();
    }
}

criarTabela();
