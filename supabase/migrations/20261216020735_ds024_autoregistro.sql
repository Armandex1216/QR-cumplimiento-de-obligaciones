-- Autoregistro desde la app de campo: marca el origen de cada persona del padrón
-- para que Seguridad pueda revisar a quienes se registraron solos.
alter table public.ds024_trabajadores
  add column if not exists origen text not null default 'padron' check (origen in ('padron', 'autoregistro'));
