set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.set_execution_time_on_insert()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare
    v_min int;
    v_max int;
    v_random_seconds int;
    v_last_execution_time timestamptz;
begin
    -- Get cooldown range (assuming only one row exists)
    select cooldown_min_seconds, cooldown_max_seconds
    into v_min, v_max
    from public.whatsapp_api_settings
    limit 1;

    -- Generate random seconds between min and max
    v_random_seconds := floor(random() * (v_max - v_min + 1) + v_min);

    -- Get the latest execution_time
    select execution_time
    into v_last_execution_time
    from public.whatsapp_inbox_messages
    where execution_time is not null
    order by execution_time desc
    limit 1;

    -- If no previous execution_time exists
    if v_last_execution_time is null then
        new.execution_time := now() + make_interval(secs => v_random_seconds);
    else
        -- If last execution_time is in the past
        if v_last_execution_time < now() then
            new.execution_time := now() + make_interval(secs => v_random_seconds);
        else
            new.execution_time := v_last_execution_time + make_interval(secs => v_random_seconds);
        end if;
    end if;

    return new;
end;
$function$
;

CREATE TRIGGER trg_set_execution_time BEFORE INSERT ON public.whatsapp_inbox_messages FOR EACH ROW EXECUTE FUNCTION public.set_execution_time_on_insert();


