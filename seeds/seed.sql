-- Andreas' real Jan 2026 CBC/CMP flags. These are unaddressed medical items - surfaced prominently in the UI so they don't get forgotten. Source: 2026 Goals Q1 review.
INSERT INTO lab_results (date, metric, value, unit, reference_low, reference_high, flag, notes)
VALUES
  ('2026-01-26', 'glucose', 163, 'mg/dL', 70, 99, 'high', 'Follow-up recommended.'),
  ('2026-01-26', 'rbc', 5.8, 'M/uL', 4.5, 5.5, 'high', 'Follow-up recommended.'),
  ('2026-01-26', 'hgb', 17.5, 'g/dL', 13.5, 17.0, 'high', 'Follow-up recommended.'),
  ('2026-01-26', 'hct', 52, '%', 40, 50, 'high', 'Follow-up recommended.'),
  ('2026-01-26', 'anion_gap', 14, 'mmol/L', 7, 13, 'high', 'Follow-up recommended.');

INSERT INTO goals (metric, target, period, active)
VALUES
  ('exercise', 3, 'weekly', 1),
  ('sleep', 30, 'monthly', 1);
