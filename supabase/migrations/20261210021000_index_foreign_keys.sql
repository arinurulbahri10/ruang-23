-- Add covering indexes for foreign keys that do not already have a leading index.
do $block$
declare
  fk record;
  v_columns text;
  v_index_name text;
begin
  for fk in
    select c.oid, c.conrelid, c.conname, c.conkey
    from pg_constraint c
    where c.contype = 'f'
      and c.connamespace = 'public'::regnamespace
      and not exists (
        select 1
        from pg_index i
        where i.indrelid = c.conrelid
          and i.indisvalid
          and (i.indkey::smallint[])[1:cardinality(c.conkey)] = c.conkey
      )
  loop
    select string_agg(format('%I', a.attname), ', ' order by k.ord)
    into v_columns
    from unnest(fk.conkey) with ordinality k(attnum, ord)
    join pg_attribute a
      on a.attrelid = fk.conrelid
     and a.attnum = k.attnum;

    v_index_name := left('idx_fk_' || fk.conrelid::regclass::text || '_' || fk.conname, 60);
    v_index_name := replace(v_index_name, '.', '_');

    execute format('create index %I on %s (%s)', v_index_name, fk.conrelid::regclass, v_columns);
  end loop;
end;
$block$;
