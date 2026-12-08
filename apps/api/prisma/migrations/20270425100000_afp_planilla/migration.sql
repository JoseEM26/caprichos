-- AFP/ONP en la planilla MENSUAL (como la plantilla de microempresa): tasas editables y AFP asignada por persona.
CREATE TABLE "afp_tasa" (
  "codigo"          VARCHAR(12)   NOT NULL,
  "nombre"          VARCHAR(40)   NOT NULL,
  "aporte"          DECIMAL(6,4)  NOT NULL DEFAULT 0,
  "comision_flujo"  DECIMAL(6,4)  NOT NULL DEFAULT 0,
  "comision_mixta"  DECIMAL(6,4)  NOT NULL DEFAULT 0,
  "prima"           DECIMAL(6,4)  NOT NULL DEFAULT 0,
  "activo"          BOOLEAN       NOT NULL DEFAULT true,
  "actualizado_en"  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "actualizado_por" BIGINT,
  CONSTRAINT "afp_tasa_pkey" PRIMARY KEY ("codigo")
);

-- Tasas de la plantilla (porcentajes como fracción: 0.10 = 10 %). El contador debe confirmarlas.
INSERT INTO "afp_tasa" ("codigo","nombre","aporte","comision_flujo","comision_mixta","prima") VALUES
  ('INTEGRA',   'AFP Integra',   0.1000, 0.0155, 0, 0.0137),
  ('PROFUTURO', 'AFP Profuturo', 0.1000, 0.0169, 0, 0.0137),
  ('PRIMA',     'AFP Prima',     0.1000, 0.0158, 0, 0.0137),
  ('HABITAT',   'AFP Habitat',   0.1000, 0.0147, 0, 0.0137),
  ('ONP',       'ONP',           0.1300, 0,      0, 0),
  ('NINGUNO',   'Sin descuento', 0,      0,      0, 0);

-- Solo las personas con fila aquí tienen descuento. Solo aplica a la modalidad MENSUAL.
CREATE TABLE "sueldo_afp" (
  "party_id"         BIGINT        NOT NULL,
  "afp_codigo"       VARCHAR(12)   NOT NULL,
  "comision_tipo"    VARCHAR(6)    NOT NULL DEFAULT 'FLUJO',
  "asignacion_familiar" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "af_prorratear"    BOOLEAN       NOT NULL DEFAULT true,
  "pct_aporte"       DECIMAL(6,4),
  "pct_prima"        DECIMAL(6,4),
  "pct_comision"     DECIMAL(6,4),
  "sis_pct"          DECIMAL(6,4)  NOT NULL DEFAULT 0,
  "actualizado_en"   TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "actualizado_por"  BIGINT,
  CONSTRAINT "sueldo_afp_pkey" PRIMARY KEY ("party_id"),
  CONSTRAINT "sueldo_afp_tipo_chk" CHECK ("comision_tipo" IN ('FLUJO','MIXTA')),
  CONSTRAINT "sueldo_afp_codigo_fkey" FOREIGN KEY ("afp_codigo") REFERENCES "afp_tasa"("codigo")
);
