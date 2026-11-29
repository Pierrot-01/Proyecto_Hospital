-- Especialidades de apoyo al diagnóstico.
--
-- El informe oficial de un estudio lo firma el especialista del servicio:
--   * IMAGENES    -> médico radiólogo        (RADIOLOGIA)
--   * LABORATORIO -> médico patólogo clínico (PATOLOGIA_CLINICA)
-- La correspondencia vive en @hhrh/contracts (ESPECIALIDAD_INFORMANTE_POR_SERVICIO).
-- Idempotente: no altera especialidades existentes con el mismo código.

INSERT INTO specialties (code, name, description, active)
VALUES
  ('RADIOLOGIA', 'Radiología',
   'Informa y firma estudios de imágenes: rayos X, tomografía, resonancia y ecografía.', true),
  ('PATOLOGIA_CLINICA', 'Patología Clínica',
   'Informa y firma los resultados del laboratorio clínico.', true)
ON CONFLICT (code) DO NOTHING;
