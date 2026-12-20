-- Phase 8: admin report functions. Each starts with is_admin().

CREATE OR REPLACE FUNCTION report_funnel(p_from timestamptz, p_to timestamptz)
RETURNS TABLE(stage text, count bigint)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT l.stage::text, count(*)
  FROM leads l
  WHERE l.created_at >= p_from AND l.created_at <= p_to
    AND l.outreach_status NOT IN ('raw','enriched')
  GROUP BY l.stage;
END;
$$;

CREATE OR REPLACE FUNCTION report_leads_by_source(p_from timestamptz, p_to timestamptz)
RETURNS TABLE(source text, count bigint)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT l.source::text, count(*)
  FROM leads l
  WHERE l.created_at >= p_from AND l.created_at <= p_to
    AND l.outreach_status NOT IN ('raw','enriched')
  GROUP BY l.source;
END;
$$;

CREATE OR REPLACE FUNCTION report_touches_by_channel_day(p_from timestamptz, p_to timestamptz)
RETURNS TABLE(day date, channel text, count bigint)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT t.sent_at::date, t.channel::text, count(*)
  FROM outreach_touches t
  WHERE t.sent_at >= p_from AND t.sent_at <= p_to AND t.status = 'done'
  GROUP BY 1, 2
  ORDER BY 1, 2;
END;
$$;

CREATE OR REPLACE FUNCTION report_reply_rate_by_channel(p_from timestamptz, p_to timestamptz)
RETURNS TABLE(channel text, outbound bigint, replies bigint)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT
    t.channel::text,
    count(*) FILTER (WHERE t.direction = 'outbound' AND t.status = 'done'),
    count(*) FILTER (WHERE t.direction = 'inbound' OR t.outcome = 'replied')
  FROM outreach_touches t
  WHERE t.sent_at >= p_from AND t.sent_at <= p_to
  GROUP BY t.channel;
END;
$$;

CREATE OR REPLACE FUNCTION report_bookings_by_week(p_from timestamptz, p_to timestamptz)
RETURNS TABLE(week date, booked bigint, completed bigint)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT date_trunc('week', b.start_at)::date,
    count(*),
    count(*) FILTER (WHERE b.status = 'completed')
  FROM bookings b
  WHERE b.start_at >= p_from AND b.start_at <= p_to
  GROUP BY 1
  ORDER BY 1;
END;
$$;

CREATE OR REPLACE FUNCTION report_campaign_performance(p_from timestamptz, p_to timestamptz)
RETURNS TABLE(campaign text, enrolled bigint, active bigint, replied bigint, booked bigint)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT c.name,
    count(e.id),
    count(e.id) FILTER (WHERE e.status = 'active'),
    count(e.id) FILTER (WHERE e.status = 'replied'),
    count(e.id) FILTER (WHERE e.stop_reason = 'booked')
  FROM campaigns c
  LEFT JOIN enrollments e ON e.campaign_id = c.id
    AND e.enrolled_at >= p_from AND e.enrolled_at <= p_to
  GROUP BY c.name;
END;
$$;

CREATE OR REPLACE FUNCTION report_import_batch_yield(p_from timestamptz, p_to timestamptz)
RETURNS TABLE(batch text, raw_count bigint, qualified bigint, replied bigint, booked bigint)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT b.name,
    count(l.id) FILTER (WHERE l.outreach_status IN ('raw','enriched')),
    count(l.id) FILTER (WHERE l.outreach_status = 'qualified'),
    count(l.id) FILTER (WHERE l.outreach_status = 'replied'),
    count(l.id) FILTER (WHERE l.outreach_status = 'booked')
  FROM import_batches b
  LEFT JOIN leads l ON l.import_batch_id = b.id
  WHERE b.created_at >= p_from AND b.created_at <= p_to
  GROUP BY b.name;
END;
$$;
