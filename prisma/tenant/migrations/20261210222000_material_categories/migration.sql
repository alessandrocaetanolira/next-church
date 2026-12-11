CREATE TABLE "MaterialCategory" (
  "name" TEXT NOT NULL PRIMARY KEY COLLATE NOCASE
);

INSERT OR IGNORE INTO "MaterialCategory" ("name")
VALUES ('Limpeza'), ('Cantina'), ('Louvor'), ('Escritório'), ('Outros');

INSERT OR IGNORE INTO "MaterialCategory" ("name")
SELECT DISTINCT TRIM("category") FROM "Material"
WHERE "deletedAt" IS NULL AND TRIM("category") <> '';
