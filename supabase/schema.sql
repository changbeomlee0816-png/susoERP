-- 강동유외과 설문조사 — Supabase 스키마
-- Supabase 대시보드 → SQL Editor 에 그대로 붙여넣고 실행하세요. 여러 번 실행해도 안전합니다.
--
-- 보안 설계
--  * 두 테이블 모두 RLS 를 켜고 정책을 두지 않습니다. → anon 키로는 테이블에 직접 접근 불가.
--  * 필요한 동작만 security definer 함수로 열어 둡니다.
--  * 환자 응답 조회/수정/삭제는 설문마다 발급되는 admin_token(UUID)을 아는 경우에만 가능합니다.
--    이 토큰은 환자 링크에 절대 포함되지 않고 관리자 기기에만 저장됩니다.

create extension if not exists pgcrypto;

create table if not exists public.gdys_surveys (
  id             text primary key,
  title          text        not null,
  description    text,
  thanks_message text,
  questions      jsonb       not null default '[]'::jsonb,
  published      boolean     not null default true,
  admin_token    uuid        not null default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- 앱 업데이트로 추가된 열 (이미 있으면 그냥 넘어갑니다)
alter table public.gdys_surveys
  add column if not exists settings jsonb not null default '{}'::jsonb;

create table if not exists public.gdys_responses (
  id         uuid primary key default gen_random_uuid(),
  survey_id  text        not null references public.gdys_surveys (id) on delete cascade,
  answers    jsonb       not null default '[]'::jsonb,
  meta       jsonb       not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists gdys_responses_survey_idx
  on public.gdys_responses (survey_id, created_at desc);

alter table public.gdys_surveys   enable row level security;
alter table public.gdys_responses enable row level security;

revoke all on public.gdys_surveys   from anon, authenticated;
revoke all on public.gdys_responses from anon, authenticated;

-- 반환 열이 바뀐 함수는 새로 만들기 전에 지웁니다. (구버전에서 올라올 때 필요)
drop function if exists public.gdys_public_survey(text);
drop function if exists public.gdys_list_surveys(text[]);
drop function if exists public.gdys_create_survey(text, text, text, text, jsonb, boolean);
drop function if exists public.gdys_update_survey(text, uuid, text, text, text, jsonb, boolean);

-- ─────────────────────────────────────────────────────────────
-- 환자용: 공개된 설문 1건 조회 (admin_token 은 내려주지 않습니다)
-- ─────────────────────────────────────────────────────────────
create or replace function public.gdys_public_survey(p_id text)
returns table (
  id text, title text, description text, thanks_message text,
  questions jsonb, published boolean, settings jsonb,
  created_at timestamptz, updated_at timestamptz
)
language sql security definer set search_path = public as $$
  select s.id, s.title, s.description, s.thanks_message,
         s.questions, s.published, s.settings, s.created_at, s.updated_at
  from public.gdys_surveys s
  where s.id = p_id and s.published;
$$;

-- ─────────────────────────────────────────────────────────────
-- 환자용: 응답 제출
-- ─────────────────────────────────────────────────────────────
create or replace function public.gdys_submit_response(
  p_survey_id text,
  p_answers   jsonb,
  p_meta      jsonb default '{}'::jsonb
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.gdys_surveys where id = p_survey_id and published) then
    raise exception '설문을 찾을 수 없거나 마감되었습니다.';
  end if;

  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) > 200 then
    raise exception '응답 형식이 올바르지 않습니다.';
  end if;

  insert into public.gdys_responses (survey_id, answers, meta)
  values (p_survey_id, p_answers, coalesce(p_meta, '{}'::jsonb))
  returning id into v_id;

  return v_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- 관리자용
-- ─────────────────────────────────────────────────────────────
create or replace function public.gdys_create_survey(
  p_id             text,
  p_title          text,
  p_description    text,
  p_thanks_message text,
  p_questions      jsonb,
  p_published      boolean,
  p_settings       jsonb default '{}'::jsonb
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_token uuid;
begin
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) > 50 then
    raise exception '질문은 최대 50개까지 가능합니다.';
  end if;

  insert into public.gdys_surveys
    (id, title, description, thanks_message, questions, published, settings)
  values (p_id, coalesce(nullif(p_title, ''), '제목 없는 설문'), p_description,
          p_thanks_message, p_questions, coalesce(p_published, true),
          coalesce(p_settings, '{}'::jsonb))
  returning admin_token into v_token;

  return v_token;
end;
$$;

create or replace function public.gdys_update_survey(
  p_id             text,
  p_token          uuid,
  p_title          text,
  p_description    text,
  p_thanks_message text,
  p_questions      jsonb,
  p_published      boolean,
  p_settings       jsonb default '{}'::jsonb
)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) > 50 then
    raise exception '질문은 최대 50개까지 가능합니다.';
  end if;

  update public.gdys_surveys
     set title          = coalesce(nullif(p_title, ''), '제목 없는 설문'),
         description    = p_description,
         thanks_message = p_thanks_message,
         questions      = p_questions,
         published      = coalesce(p_published, true),
         settings       = coalesce(p_settings, '{}'::jsonb),
         updated_at     = now()
   where id = p_id and admin_token = p_token;

  if not found then
    raise exception '권한이 없거나 설문을 찾을 수 없습니다.';
  end if;
end;
$$;

create or replace function public.gdys_delete_survey(p_id text, p_token uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.gdys_surveys where id = p_id and admin_token = p_token;
  if not found then
    raise exception '권한이 없거나 설문을 찾을 수 없습니다.';
  end if;
end;
$$;

create or replace function public.gdys_list_surveys(p_tokens text[])
returns table (
  id text, title text, description text, thanks_message text,
  questions jsonb, published boolean, settings jsonb,
  created_at timestamptz, updated_at timestamptz, response_count bigint
)
language sql security definer set search_path = public as $$
  select s.id, s.title, s.description, s.thanks_message,
         s.questions, s.published, s.settings, s.created_at, s.updated_at,
         (select count(*) from public.gdys_responses r where r.survey_id = s.id)
  from public.gdys_surveys s
  where s.admin_token::text = any (p_tokens)
  order by s.updated_at desc;
$$;

create or replace function public.gdys_list_responses(p_survey_id text, p_token uuid)
returns table (
  id uuid, survey_id text, answers jsonb, meta jsonb, created_at timestamptz
)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.gdys_surveys s where s.id = p_survey_id and s.admin_token = p_token
  ) then
    raise exception '권한이 없습니다.';
  end if;

  return query
    select r.id, r.survey_id, r.answers, r.meta, r.created_at
    from public.gdys_responses r
    where r.survey_id = p_survey_id
    order by r.created_at desc
    limit 2000;
end;
$$;

create or replace function public.gdys_count_responses(p_survey_id text, p_token uuid)
returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.gdys_surveys s where s.id = p_survey_id and s.admin_token = p_token
  ) then
    raise exception '권한이 없습니다.';
  end if;

  return (select count(*) from public.gdys_responses r where r.survey_id = p_survey_id);
end;
$$;

create or replace function public.gdys_delete_response(
  p_survey_id text, p_token uuid, p_response_id uuid
)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.gdys_surveys s where s.id = p_survey_id and s.admin_token = p_token
  ) then
    raise exception '권한이 없습니다.';
  end if;

  delete from public.gdys_responses where id = p_response_id and survey_id = p_survey_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- 실행 권한: anon 키는 아래 함수들만 호출할 수 있습니다.
-- ─────────────────────────────────────────────────────────────
grant execute on function public.gdys_public_survey(text)                            to anon, authenticated;
grant execute on function public.gdys_submit_response(text, jsonb, jsonb)            to anon, authenticated;
grant execute on function public.gdys_create_survey(text, text, text, text, jsonb, boolean, jsonb) to anon, authenticated;
grant execute on function public.gdys_update_survey(text, uuid, text, text, text, jsonb, boolean, jsonb) to anon, authenticated;
grant execute on function public.gdys_delete_survey(text, uuid)                      to anon, authenticated;
grant execute on function public.gdys_list_surveys(text[])                           to anon, authenticated;
grant execute on function public.gdys_list_responses(text, uuid)                     to anon, authenticated;
grant execute on function public.gdys_count_responses(text, uuid)                    to anon, authenticated;
grant execute on function public.gdys_delete_response(text, uuid, uuid)              to anon, authenticated;
