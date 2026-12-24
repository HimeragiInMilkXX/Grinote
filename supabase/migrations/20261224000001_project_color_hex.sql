-- Allow arbitrary 6-digit hex colors (#rrggbb) in projects.color.
-- Backfills legacy preset keys to their hex equivalents and keeps both valid in the check constraint.

alter table public.projects drop constraint if exists projects_color_check;

update public.projects
   set color = case color
     when 'teal'   then '#0f766e'
     when 'amber'  then '#b45309'
     when 'violet' then '#7c3aed'
     when 'blue'   then '#2563eb'
     when 'rose'   then '#e11d48'
     when 'green'  then '#15803d'
     when 'orange' then '#c2410c'
     when 'cyan'   then '#0e7490'
     when 'pink'   then '#c026d3'
     when 'slate'  then '#475569'
     else color
   end
 where color in ('teal','amber','violet','blue','rose','green','orange','cyan','pink','slate');

alter table public.projects
  add constraint projects_color_check
    check (
      color ~ '^#[0-9a-fA-F]{6}$'
      or color in ('teal','amber','violet','blue','rose','green','orange','cyan','pink','slate')
    );
