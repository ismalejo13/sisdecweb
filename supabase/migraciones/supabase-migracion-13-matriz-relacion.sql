-- Agregar campos para la Matriz de Relación a la tabla empresas
-- Por defecto, se asignan valores equitativos (aprox. 33.33% cada uno) para no romper evaluaciones pasadas.

ALTER TABLE public.empresas
ADD COLUMN peso_funciones NUMERIC(5, 2) NOT NULL DEFAULT 33.33,
ADD COLUMN peso_comportamientos NUMERIC(5, 2) NOT NULL DEFAULT 33.33,
ADD COLUMN peso_indicadores NUMERIC(5, 2) NOT NULL DEFAULT 33.34;
