# Diccionario de datos · base de producción (PostgreSQL 18 + pgvector)

> Generado automáticamente desde el esquema real de producción (Railway) en solo lectura.

## account_onboarding

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| user_id | uuid | no | PK |
| access_level | character_varying | no |  |
| origin | character_varying | no |  |
| must_change_password | boolean | no |  |
| temp_password_expires_at | timestamp_with_time_zone | sí |  |
| registered_by | uuid | sí | FK |
| verified_by | uuid | sí | FK |
| verified_at | timestamp_with_time_zone | sí |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |

Relaciones: `registered_by` → users, `user_id` → users, `verified_by` → users

## appointments

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| code | character_varying | no |  |
| patient_id | uuid | no | FK |
| doctor_id | uuid | no | FK |
| specialty_id | uuid | no | FK |
| date_time | timestamp_with_time_zone | no |  |
| status | appointment_status | no |  |
| consultorio | character_varying | no |  |
| booking_channel | booking_channel | no |  |
| booked_by_user_id | uuid | no | FK |
| cancellation_reason | character_varying | sí |  |
| cancelled_at | timestamp_with_time_zone | sí |  |
| cancelled_by_user_id | uuid | sí | FK |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |
| version | integer | no |  |

Relaciones: `booked_by_user_id` → users, `cancelled_by_user_id` → users, `doctor_id` → doctors, `patient_id` → patients, `specialty_id` → specialties

## audit_events

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| sequence | bigint | no |  |
| event_type | character_varying | no |  |
| actor_user_id | uuid | sí | FK |
| actor_roles | ARRAY | no |  |
| action | character_varying | no |  |
| resource_type | character_varying | no |  |
| resource_id | character_varying | sí |  |
| result | audit_result | no |  |
| ip_origin | character_varying | no |  |
| user_agent | character_varying | sí |  |
| occurred_at | timestamp_with_time_zone | no |  |
| metadata | jsonb | no |  |
| prev_hash | character | sí |  |
| hash | character | no |  |

Relaciones: `actor_user_id` → users

## auditor_scopes

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| auditor_user_id | uuid | no | FK |
| scope_type | auditor_scope_type | no |  |
| scope_ref | character_varying | no |  |
| granted_by | uuid | sí | FK |
| granted_at | timestamp_with_time_zone | no |  |
| revoked_at | timestamp_with_time_zone | sí |  |

Relaciones: `auditor_user_id` → users, `granted_by` → users

## diagnostic_results

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| patient_id | uuid | no | FK |
| service_type | diagnostic_service_type | no |  |
| area_or_modality | character_varying | no |  |
| exam_code | character_varying | no |  |
| exam_name | character_varying | no |  |
| status | diagnostic_status | no |  |
| uploaded_by_user_id | uuid | no | FK |
| report_file_key | character_varying | no |  |
| report_file_name | character_varying | no |  |
| report_mime_type | character_varying | no |  |
| report_size_bytes | integer | no |  |
| report_hash_sha256 | character_varying | no |  |
| validated_by_doctor_id | uuid | sí | FK |
| validated_at | timestamp_with_time_zone | sí |  |
| hmac_signature | character_varying | sí |  |
| qr_payload | character_varying | sí |  |
| rejection_reason | character_varying | sí |  |
| version | integer | no |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |

Relaciones: `patient_id` → patients, `uploaded_by_user_id` → users, `validated_by_doctor_id` → doctors

## diagnostic_study_assets

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| result_id | uuid | no | FK |
| file_key | character_varying | no |  |
| file_name | character_varying | no |  |
| mime_type | character_varying | no |  |
| size_bytes | integer | no |  |
| hash_sha256 | character_varying | no |  |
| asset_order | smallint | no |  |
| created_at | timestamp_with_time_zone | no |  |

Relaciones: `result_id` → diagnostic_results

## doctor_schedule_blocks

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| doctor_id | uuid | no | FK |
| date | character_varying | no |  |
| reason | text | no |  |
| blocked_by_user_id | uuid | no | FK |
| active | boolean | no |  |
| created_at | timestamp_with_time_zone | no |  |
| unblocked_at | timestamp_with_time_zone | sí |  |
| unblocked_by_user_id | uuid | sí | FK |

Relaciones: `blocked_by_user_id` → users, `doctor_id` → doctors, `unblocked_by_user_id` → users

## doctor_schedules

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| doctor_id | uuid | no | FK |
| day_of_week | smallint | no |  |
| start_time | character_varying | no |  |
| end_time | character_varying | no |  |
| slot_duration_minutes | integer | no |  |
| consultorio | character_varying | no |  |
| active | boolean | no |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |

Relaciones: `doctor_id` → doctors

## doctors

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| user_id | uuid | no | FK |
| specialty_id | uuid | no | FK |
| cmp_number | character_varying | no |  |
| rne_number | character_varying | sí |  |
| active | boolean | no |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |

Relaciones: `specialty_id` → specialties, `user_id` → users

## document_embeddings

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| category | character_varying | no |  |
| title | character_varying | no |  |
| content | text | no |  |
| keywords | ARRAY | sí |  |
| metadata | jsonb | no |  |
| created_at | timestamp_with_time_zone | no |  |
| embedding | vector | sí |  |
| source_document | character_varying | sí |  |
| official_reference | character_varying | sí |  |
| last_reviewed_at | timestamp_with_time_zone | sí |  |
| source_url | text | sí |  |
| source_verified_at | timestamp_with_time_zone | sí |  |

## identity_verification_requests

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| user_id | uuid | no | FK |
| status | character_varying | no |  |
| document_front_key | character_varying | no |  |
| document_back_key | character_varying | no |  |
| selfie_key | character_varying | no |  |
| rejection_reason | character_varying | sí |  |
| reviewed_by | uuid | sí | FK |
| reviewed_at | timestamp_with_time_zone | sí |  |
| created_at | timestamp_with_time_zone | no |  |

Relaciones: `reviewed_by` → users, `user_id` → users

## outbox

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| event_type | character_varying | no |  |
| payload | jsonb | no |  |
| status | outbox_status | no |  |
| attempts | smallint | no |  |
| next_attempt_at | timestamp_with_time_zone | no |  |
| created_at | timestamp_with_time_zone | no |  |
| processed_at | timestamp_with_time_zone | sí |  |
| last_error | text | sí |  |

## password_reset_tokens

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| user_id | uuid | no | FK |
| token_hash | character | no |  |
| requested_ip | character_varying | sí |  |
| expires_at | timestamp_with_time_zone | no |  |
| used_at | timestamp_with_time_zone | sí |  |
| created_at | timestamp_with_time_zone | no |  |

Relaciones: `user_id` → users

## patients

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| user_id | uuid | sí | FK |
| document_type | character_varying | no |  |
| document_number | character_varying | no |  |
| first_name | character_varying | no |  |
| last_name | character_varying | no |  |
| birth_date | date | no |  |
| legal_guardian_user_id | uuid | sí | FK |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |

Relaciones: `legal_guardian_user_id` → users, `user_id` → users

## permissions

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| code | character_varying | no | PK |
| resource | character_varying | no |  |
| action | character_varying | no |  |
| scope_type | permission_scope | no |  |
| description | character_varying | no |  |

## representation_evidence

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| representation_id | uuid | no | FK |
| object_key | text | no |  |
| mime_type | character_varying | no |  |
| sha256 | character | no |  |
| size_bytes | bigint | no |  |
| uploaded_by | uuid | sí | FK |
| created_at | timestamp_with_time_zone | no |  |

Relaciones: `representation_id` → representations, `uploaded_by` → users

## representation_scopes

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| representation_id | uuid | no | PK |
| scope_code | representation_scope | no | PK |

Relaciones: `representation_id` → representations

## representations

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| patient_id | uuid | no | FK |
| representative_user_id | uuid | no | FK |
| status | representation_status | no |  |
| starts_at | timestamp_with_time_zone | sí |  |
| ends_at | timestamp_with_time_zone | sí |  |
| requested_by | uuid | sí | FK |
| granted_by | uuid | sí | FK |
| revoked_by | uuid | sí | FK |
| revoked_at | timestamp_with_time_zone | sí |  |
| rejection_reason | character_varying | sí |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |
| verification_reference | text | sí |  |
| verification_source | character_varying | sí |  |
| rejected_by | uuid | sí | FK |
| rejected_at | timestamp_with_time_zone | sí |  |

Relaciones: `granted_by` → users, `patient_id` → patients, `rejected_by` → users, `representative_user_id` → users, `requested_by` → users, `revoked_by` → users

## role_permissions

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| role_code | character_varying | no | PK |
| permission_code | character_varying | no | PK |

Relaciones: `permission_code` → permissions, `role_code` → roles

## roles

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| code | character_varying | no | PK |
| name | character_varying | no |  |
| description | character_varying | no |  |
| is_system | boolean | no |  |

## sessions

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| user_id | uuid | no | FK |
| refresh_token_hash | character | no |  |
| csrf_secret_hash | character | no |  |
| ip_origin | character_varying | no |  |
| user_agent | character_varying | sí |  |
| status | session_status | no |  |
| created_at | timestamp_with_time_zone | no |  |
| last_seen_at | timestamp_with_time_zone | no |  |
| absolute_expires_at | timestamp_with_time_zone | no |  |
| revoked_at | timestamp_with_time_zone | sí |  |
| revoked_reason | character_varying | sí |  |

Relaciones: `user_id` → users

## specialties

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| code | character_varying | no |  |
| name | character_varying | no |  |
| description | character_varying | no |  |
| active | boolean | no |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |

## storage_cleanup_candidates

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| bucket | character_varying | no |  |
| object_key | character_varying | no |  |
| result_id | uuid | sí | FK |
| origin | character_varying | no |  |
| reason | character_varying | no |  |
| status | character_varying | no |  |
| attempts | smallint | no |  |
| max_attempts | smallint | no |  |
| next_attempt_at | timestamp_with_time_zone | no |  |
| locked_until | timestamp_with_time_zone | sí |  |
| last_error | text | sí |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |
| processed_at | timestamp_with_time_zone | sí |  |
| claim_token | uuid | sí |  |

Relaciones: `result_id` → diagnostic_results

## user_roles

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| user_id | uuid | no | PK |
| role_code | character_varying | no | PK |
| assigned_by | uuid | sí | FK |
| assigned_at | timestamp_with_time_zone | no |  |

Relaciones: `assigned_by` → users, `role_code` → roles, `user_id` → users

## users

| Columna | Tipo | Nulo | Clave |
|---|---|---|---|
| id | uuid | no | PK |
| document_type | character_varying | no |  |
| document_number | character_varying | no |  |
| first_name | character_varying | no |  |
| last_name | character_varying | no |  |
| email | character_varying | sí |  |
| phone | character_varying | sí |  |
| password_hash | text | no |  |
| status | user_status | no |  |
| failed_attempts | smallint | no |  |
| last_failed_at | timestamp_with_time_zone | sí |  |
| locked_until | timestamp_with_time_zone | sí |  |
| password_changed_at | timestamp_with_time_zone | sí |  |
| last_login_at | timestamp_with_time_zone | sí |  |
| created_at | timestamp_with_time_zone | no |  |
| updated_at | timestamp_with_time_zone | no |  |
| version | integer | no |  |

