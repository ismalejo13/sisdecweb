-- Tabla cabecera para evaluación de indicadores
CREATE TABLE IF NOT EXISTS public.evaluacion_indicadores (
    id uuid NOT NULL DEFAULT extensions.uuid_generate_v4(),
    empresa_id uuid NOT NULL,
    empleado_id uuid,
    empleado_nombre text NOT NULL,
    evaluador_nombre text NOT NULL,
    promedio numeric,
    created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT evaluacion_indicadores_pkey PRIMARY KEY (id),
    CONSTRAINT evaluacion_indicadores_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE,
    CONSTRAINT evaluacion_indicadores_empleado_id_fkey FOREIGN KEY (empleado_id) REFERENCES public.empleados(id) ON DELETE SET NULL
);

-- Tabla detalle para cada indicador
CREATE TABLE IF NOT EXISTS public.indicador_detalle (
    id uuid NOT NULL DEFAULT extensions.uuid_generate_v4(),
    evaluacion_id uuid NOT NULL,
    indicador_nombre text NOT NULL,
    calificacion numeric NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT indicador_detalle_pkey PRIMARY KEY (id),
    CONSTRAINT indicador_detalle_evaluacion_id_fkey FOREIGN KEY (evaluacion_id) REFERENCES public.evaluacion_indicadores(id) ON DELETE CASCADE
);

-- Políticas RLS
ALTER TABLE public.evaluacion_indicadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indicador_detalle ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lectura y escritura abierta provisional" ON public.evaluacion_indicadores
    FOR ALL
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Lectura y escritura abierta provisional" ON public.indicador_detalle
    FOR ALL
    USING (true)
    WITH CHECK (true);
