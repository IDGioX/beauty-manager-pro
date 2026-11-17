-- Parola di recupero della password, salvata come hash (prima stava in chiaro nel localStorage di un solo PC)
ALTER TABLE users ADD COLUMN recovery_hash TEXT;
