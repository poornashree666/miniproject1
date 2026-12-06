-- Optional initial seed script for voice_upi_db
USE voice_upi_db;

INSERT IGNORE INTO user_preferences (user_id, language, text_size, speech_speed, auto_speak, mic_consent_granted)
SELECT id, 'en', 'large', 'slow', 1, 0
FROM users
WHERE id = 'user-demo-elder';
