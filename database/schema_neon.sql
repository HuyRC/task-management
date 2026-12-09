-- Database Schema for Neon PostgreSQL

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_status') THEN
    CREATE TYPE task_status AS ENUM ('todo', 'in_progress', 'completed', 'overdue');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_priority') THEN
    CREATE TYPE task_priority AS ENUM ('high', 'medium', 'low');
  END IF;
END $$;

-- Table: projects
CREATE TABLE IF NOT EXISTS public.projects (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL,
  name        text        NOT NULL,
  description text,
  color       text,
  status      text        NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'on_hold', 'completed')),
  due_date    timestamptz,
  is_archived boolean     NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id  ON public.projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_status   ON public.projects(user_id, status);
CREATE INDEX IF NOT EXISTS idx_projects_archived ON public.projects(user_id, is_archived);

-- Table: tags
CREATE TABLE IF NOT EXISTS public.tags (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name    text NOT NULL,
  color   text
);

CREATE INDEX IF NOT EXISTS idx_tags_user_id ON public.tags(user_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_tags_user_name'
  ) THEN
    ALTER TABLE public.tags ADD CONSTRAINT uq_tags_user_name UNIQUE (user_id, name);
  END IF;
END $$;

-- Table: tasks
CREATE TABLE IF NOT EXISTS public.tasks (
  id               uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid          NOT NULL,
  project_id       uuid          REFERENCES public.projects(id) ON DELETE SET NULL,

  title            text          NOT NULL,
  description      text,

  status           task_status   NOT NULL DEFAULT 'todo',
  priority         task_priority NOT NULL DEFAULT 'medium',

  start_date       date          NOT NULL DEFAULT CURRENT_DATE,
  due_date         date,
  start_time       time,
  end_time         time,

  created_at       timestamptz   NOT NULL DEFAULT now(),
  updated_at       timestamptz   NOT NULL DEFAULT now(),
  completed_at     timestamptz,

  notified_at      timestamptz,
  email_sent_at    timestamptz,
  email_3h_sent_at timestamptz,
  recurring_rule_id uuid
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_id    ON public.tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON public.tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status     ON public.tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date   ON public.tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_status_due_date
  ON public.tasks(status, due_date)
  WHERE due_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON public.tasks(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_user_start_date_time
  ON public.tasks(user_id, start_date DESC)
  WHERE start_time IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_due_after_start'
  ) THEN
    ALTER TABLE public.tasks ADD CONSTRAINT chk_tasks_due_after_start
      CHECK (due_date IS NULL OR due_date >= start_date);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_end_time_after_start'
  ) THEN
    ALTER TABLE public.tasks ADD CONSTRAINT chk_tasks_end_time_after_start
      CHECK (
        NOT (
          start_date IS NOT NULL
          AND due_date   IS NOT NULL
          AND start_date = due_date
          AND start_time IS NOT NULL
          AND end_time   IS NOT NULL
          AND end_time < start_time
        )
      );
  END IF;
END $$;

-- Table: task_tags (junction)
CREATE TABLE IF NOT EXISTS public.task_tags (
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  tag_id  uuid NOT NULL REFERENCES public.tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (task_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_task_tags_tag_id ON public.task_tags(tag_id);

-- Table: attachments
CREATE TABLE IF NOT EXISTS public.attachments (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id      uuid        NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id      uuid        NOT NULL,
  storage_path text        NOT NULL,
  file_name    text        NOT NULL,
  file_size    bigint,
  mime_type    text,
  uploaded_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attachments_task_id ON public.attachments(task_id);
CREATE INDEX IF NOT EXISTS idx_attachments_user_id ON public.attachments(user_id);

-- Table: notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL,
  task_id    uuid        REFERENCES public.tasks(id) ON DELETE CASCADE,
  type       text        NOT NULL DEFAULT 'due_soon',
  title      text        NOT NULL,
  body       text,
  is_read    boolean     NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id    ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);

-- Table: recurring_tasks
CREATE TABLE IF NOT EXISTS public.recurring_tasks (
  id               uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid          NOT NULL,

  title            text          NOT NULL,
  description      text,
  priority         task_priority NOT NULL DEFAULT 'medium',
  project_id       uuid          REFERENCES public.projects(id) ON DELETE SET NULL,
  tag_ids          uuid[]        NOT NULL DEFAULT '{}',
  start_time       time,
  end_time         time,

  recurrence_type  text          NOT NULL CHECK (recurrence_type IN (
                     'daily', 'weekdays', 'weekly', 'monthly', 'yearly'
                   )),
  interval_value   integer       NOT NULL DEFAULT 1 CHECK (interval_value >= 1),
  days_of_week     integer[]     DEFAULT NULL,
  day_of_month     integer       DEFAULT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  month_of_year    integer       DEFAULT NULL CHECK (month_of_year BETWEEN 1 AND 12),

  start_date       date          NOT NULL DEFAULT CURRENT_DATE,
  end_date         date          DEFAULT NULL,
  max_occurrences  integer       DEFAULT NULL CHECK (max_occurrences >= 1),
  occurrences      integer       NOT NULL DEFAULT 0,

  is_active        boolean       NOT NULL DEFAULT true,
  last_generated   date          DEFAULT NULL,
  next_occurrence  date          DEFAULT NULL,

  created_at       timestamptz   NOT NULL DEFAULT now(),
  updated_at       timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recurring_tasks_due
  ON public.recurring_tasks(is_active, next_occurrence)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_recurring_tasks_user
  ON public.recurring_tasks(user_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.recurring_tasks'::regclass
      AND conname = 'chk_recurring_end_after_start'
  ) THEN
    ALTER TABLE public.recurring_tasks ADD CONSTRAINT chk_recurring_end_after_start
      CHECK (end_date IS NULL OR end_date >= start_date);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.recurring_tasks'::regclass
      AND conname = 'chk_recurring_end_time_after_start'
  ) THEN
    ALTER TABLE public.recurring_tasks ADD CONSTRAINT chk_recurring_end_time_after_start
      CHECK (start_time IS NULL OR end_time IS NULL OR end_time >= start_time);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_tasks_recurring_rule'
  ) THEN
    ALTER TABLE public.tasks ADD CONSTRAINT fk_tasks_recurring_rule
      FOREIGN KEY (recurring_rule_id) REFERENCES public.recurring_tasks(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tasks_recurring_rule_id ON public.tasks(recurring_rule_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tasks_recurring_rule_start_date
  ON public.tasks(recurring_rule_id, start_date)
  WHERE recurring_rule_id IS NOT NULL;

-- Trigger: auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recurring_tasks_updated_at ON public.recurring_tasks;
CREATE TRIGGER trg_recurring_tasks_updated_at
  BEFORE UPDATE ON public.recurring_tasks
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- Trigger: auto-set completed_at timestamp
CREATE OR REPLACE FUNCTION public.handle_task_completed()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    NEW.completed_at = now();
  END IF;

  IF NEW.status <> 'completed' AND OLD.status = 'completed' THEN
    NEW.completed_at = NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tasks_completed_at ON public.tasks;
CREATE TRIGGER trg_tasks_completed_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE PROCEDURE public.handle_task_completed();

-- Stored Procedure: build task JSON with nested tags and project
CREATE OR REPLACE FUNCTION public._get_task_with_tags(p_task_id uuid)
RETURNS json
LANGUAGE sql
STABLE
AS $$
  SELECT row_to_json(t) FROM (
    SELECT
      tk.*,
      CASE 
        WHEN pr.id IS NOT NULL THEN json_build_object('id', pr.id, 'name', pr.name, 'color', pr.color)
        ELSE NULL 
      END AS project,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'tag_id', tt.tag_id,
              'tags', json_build_object(
                'id',    tg.id,
                'name',  tg.name,
                'color', tg.color
              )
            )
          )
          FROM public.task_tags tt
          JOIN public.tags tg ON tg.id = tt.tag_id
          WHERE tt.task_id = tk.id
        ),
        '[]'::json
      ) AS task_tags
    FROM public.tasks tk
    LEFT JOIN public.projects pr ON pr.id = tk.project_id
    WHERE tk.id = p_task_id
  ) t;
$$;

-- Stored Procedure: create task and attach tags atomically
CREATE OR REPLACE FUNCTION public.create_task_with_tags(
  p_user_id           uuid,
  p_title             text,
  p_description       text    DEFAULT NULL,
  p_status            text    DEFAULT 'todo',
  p_priority          text    DEFAULT 'medium',
  p_start_date        date    DEFAULT CURRENT_DATE,
  p_due_date          date    DEFAULT NULL,
  p_project_id        uuid    DEFAULT NULL,
  p_tag_ids           uuid[]  DEFAULT NULL,
  p_start_time        time    DEFAULT NULL,
  p_end_time          time    DEFAULT NULL,
  p_recurring_rule_id uuid    DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
AS $$
DECLARE
  v_task_id uuid;
BEGIN
  INSERT INTO public.tasks (
    user_id, title, description,
    status, priority,
    start_date, due_date, project_id,
    start_time, end_time, recurring_rule_id
  )
  VALUES (
    p_user_id, p_title, p_description,
    p_status::task_status, p_priority::task_priority,
    COALESCE(p_start_date, CURRENT_DATE), p_due_date, p_project_id,
    p_start_time, p_end_time, p_recurring_rule_id
  )
  RETURNING id INTO v_task_id;

  IF p_tag_ids IS NOT NULL AND array_length(p_tag_ids, 1) > 0 THEN
    INSERT INTO public.task_tags (task_id, tag_id)
    SELECT v_task_id, UNNEST(p_tag_ids)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN public._get_task_with_tags(v_task_id);
END;
$$;

-- Stored Procedure: update task and sync tags atomically
CREATE OR REPLACE FUNCTION public.update_task_with_tags(
  p_task_id          uuid,
  p_user_id          uuid,
  p_title            text    DEFAULT NULL,
  p_description      text    DEFAULT NULL,
  p_status           text    DEFAULT NULL,
  p_priority         text    DEFAULT NULL,
  p_start_date       date    DEFAULT NULL,
  p_due_date         date    DEFAULT NULL,
  p_project_id       uuid    DEFAULT NULL,
  p_tag_ids          uuid[]  DEFAULT NULL,
  p_clear_due_date   bool    DEFAULT false,
  p_clear_project_id bool    DEFAULT false,
  p_start_time       time    DEFAULT NULL,
  p_end_time         time    DEFAULT NULL,
  p_clear_start_time bool    DEFAULT false,
  p_clear_end_time   bool    DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
AS $$
DECLARE
  v_rows_updated int;
BEGIN
  UPDATE public.tasks
  SET
    title       = COALESCE(p_title,       title),
    description = COALESCE(p_description, description),
    status      = COALESCE(p_status::task_status,     status),
    priority    = COALESCE(p_priority::task_priority,  priority),
    start_date  = COALESCE(p_start_date,  start_date),
    due_date    = CASE
                    WHEN p_clear_due_date   THEN NULL
                    ELSE COALESCE(p_due_date,   due_date)
                  END,
    project_id  = CASE
                    WHEN p_clear_project_id THEN NULL
                    ELSE COALESCE(p_project_id, project_id)
                  END,
    start_time  = CASE
                    WHEN p_clear_start_time THEN NULL
                    ELSE COALESCE(p_start_time, start_time)
                  END,
    end_time    = CASE
                    WHEN p_clear_end_time   THEN NULL
                    ELSE COALESCE(p_end_time,   end_time)
                  END
  WHERE id      = p_task_id
    AND user_id = p_user_id;

  GET DIAGNOSTICS v_rows_updated = ROW_COUNT;

  IF v_rows_updated = 0 THEN
    RAISE EXCEPTION 'Task not found or access denied' USING ERRCODE = 'P0404';
  END IF;

  IF p_tag_ids IS NOT NULL THEN
    DELETE FROM public.task_tags WHERE task_id = p_task_id;
    IF array_length(p_tag_ids, 1) > 0 THEN
      INSERT INTO public.task_tags (task_id, tag_id)
      SELECT p_task_id, UNNEST(p_tag_ids)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN public._get_task_with_tags(p_task_id);
END;
$$;

-- Table: user_sessions
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id             text        PRIMARY KEY,
  user_id        uuid        NOT NULL,
  device_name    text        NOT NULL,
  browser        text        NOT NULL,
  os             text        NOT NULL,
  device_type    text        NOT NULL DEFAULT 'desktop',
  ip_address     text,
  user_agent     text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  revoked_at     timestamptz
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions(user_id);
