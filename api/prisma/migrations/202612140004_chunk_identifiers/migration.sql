-- One tokenizer for both stored passages and incoming questions.
-- Require a separator, a letter and a digit so dates and ordinary words
-- cannot outrank semantically relevant passages.
CREATE FUNCTION docly_identifiers(input_text text) RETURNS text[]
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT ARRAY(
    SELECT DISTINCT upper(parts[1] COLLATE "C") AS code
    FROM regexp_matches(input_text COLLATE "C",
      '\m([a-zA-Z0-9]+([-_/][a-zA-Z0-9]+)+)\M', 'g') AS parts
    WHERE length(parts[1]) BETWEEN 3 AND 96
      AND parts[1] ~ '[A-Za-z]' AND parts[1] ~ '[0-9]'
    ORDER BY code
  )
$$;

ALTER TABLE chunks ADD COLUMN identifiers text[]
  GENERATED ALWAYS AS (docly_identifiers(content)) STORED NOT NULL;

CREATE INDEX chunks_identifiers_idx ON chunks USING gin (identifiers);
