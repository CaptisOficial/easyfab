//! Generic parts schedule parser, validator, diff/preview engine, and CSV/JSON exporter.
//! Keeps manufacturing planning strictly isolated from real execution progress.
use crate::{data_store as store, project_results as domain};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};

pub const MAX_PHOTO_BYTES: usize = 10 * 1024 * 1024;
pub const STANDARD_PROFILE: &str = "standard_10fab_v1";
pub const JETSKY_PROFILE: &str = "jetsky_mih_v1";

fn nullable<'de, D, T>(d: D) -> Result<Option<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(d)
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct PartsScheduleImportInput {
    pub project_id: String,
    #[serde(deserialize_with = "nullable")]
    pub expected_revision: Option<String>,
    pub file_name: String,
    pub format: String,
    pub content: String,
    pub comment: String,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct PartsSchedulePreviewChange {
    pub part_id: String,
    pub part_number: String,
    pub name: String,
    pub source_row: Option<u32>,
    pub status: String,
    pub changed_fields: Vec<String>,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct PartsSchedulePreviewConflict {
    pub code: String,
    pub source_row: Option<u32>,
    pub part_id: Option<String>,
    pub part_number: Option<String>,
    pub message: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct PartsSchedulePreview {
    pub project_id: String,
    pub expected_revision: Option<String>,
    pub source: domain::PartsScheduleSource,
    pub total_parts: usize,
    pub parts_with_dates: usize,
    pub valid_dates: usize,
    pub parts_with_photos: usize,
    pub empty_date_cells: usize,
    pub added: usize,
    pub updated: usize,
    pub unchanged: usize,
    pub removed: usize,
    pub conflicts: Vec<PartsSchedulePreviewConflict>,
    pub changes: Vec<PartsSchedulePreviewChange>,
    pub warnings: Vec<String>,
    pub can_apply: bool,
    pub is_noop: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct PartsScheduleExport {
    pub file_name: String,
    pub format: String,
    pub content: String,
}

pub struct ParsedImport {
    pub schedule: domain::PartsSchedule,
    pub photos: BTreeMap<String, (String, Vec<u8>)>,
    pub preview: PartsSchedulePreview,
}

pub fn standard_stage_definitions() -> Vec<domain::PartStageDefinition> {
    use domain::{PartStageDefinition as S, PartStageKind as K};
    vec![
        S { key: "material_arrival".into(), label: "Material arrival".into(), kind: K::Date, range_group: None, order: 0 },
        S { key: "tooling_arrival_u".into(), label: "Tooling arrival (U)".into(), kind: K::Date, range_group: None, order: 1 },
        S { key: "os_start".into(), label: "OS start".into(), kind: K::RangeStart, range_group: Some("os".into()), order: 2 },
        S { key: "os_finish".into(), label: "OS finish".into(), kind: K::RangeEnd, range_group: Some("os".into()), order: 3 },
        S { key: "jig_finish".into(), label: "Jig finish".into(), kind: K::Date, range_group: None, order: 4 },
        S { key: "tooling_arrival_y".into(), label: "Tooling arrival (Y)".into(), kind: K::Date, range_group: None, order: 5 },
        S { key: "trial_start".into(), label: "Trial start".into(), kind: K::Date, range_group: None, order: 6 },
        S { key: "fai_approval".into(), label: "FAI approval".into(), kind: K::Date, range_group: None, order: 7 },
        S { key: "fitting_check".into(), label: "Fitting check".into(), kind: K::Date, range_group: None, order: 8 },
        S { key: "mcn_submit".into(), label: "MCN submit".into(), kind: K::Date, range_group: None, order: 9 },
    ]
}

pub fn standard_attribute_definitions() -> Vec<domain::PartAttributeDefinition> {
    use domain::{PartAttributeDefinition as A, PartAttributeGroup as G};
    vec![
        A { key: "raw_material".into(), label: "Raw material".into(), group: G::Spec, order: 0 },
        A { key: "kmx_material".into(), label: "KMX material".into(), group: G::Spec, order: 1 },
        A { key: "used_at_kmx".into(), label: "Used at KMX".into(), group: G::Spec, order: 2 },
        A { key: "feasibility".into(), label: "Feasibility".into(), group: G::Spec, order: 3 },
        A { key: "additional_tool".into(), label: "Additional tool".into(), group: G::Spec, order: 4 },
        A { key: "press".into(), label: "Press".into(), group: G::Process, order: 5 },
        A { key: "ltc".into(), label: "LTC".into(), group: G::Process, order: 6 },
        A { key: "lsc".into(), label: "LSC".into(), group: G::Process, order: 7 },
        A { key: "saw".into(), label: "Saw".into(), group: G::Process, order: 8 },
        A { key: "bend".into(), label: "Bend".into(), group: G::Process, order: 9 },
        A { key: "nut_weld".into(), label: "Nut weld".into(), group: G::Process, order: 10 },
        A { key: "remark".into(), label: "Remark".into(), group: G::Notes, order: 11 },
    ]
}

fn valid_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

fn valid_iso_date(value: &str) -> bool {
    NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map(|d| d.format("%Y-%m-%d").to_string() == value)
        .unwrap_or(false)
}

fn sanitize_key(raw: &str) -> String {
    let mut out = String::new();
    let mut prev_underscore = false;
    for ch in raw.trim().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_underscore = false;
        } else if !prev_underscore && !out.is_empty() {
            out.push('_');
            prev_underscore = true;
        }
    }
    out.trim_end_matches('_').to_string()
}

fn humanize_key(key: &str) -> String {
    key.split(['_', '-'])
        .filter(|s| !s.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_ascii_uppercase(), chars.as_str()),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn norm_identity_text(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_uppercase()
}

/// Stable part ID independent of Excel/CSV row position.
pub fn stable_part_id(part_number: &str, name: &str, model: &str) -> String {
    let pn = norm_identity_text(part_number);
    let key = if !pn.is_empty() {
        format!("pn:{pn}")
    } else {
        format!("nopn:{}|{}", norm_identity_text(name), norm_identity_text(model))
    };
    let digest = store::hash(key.as_bytes());
    format!("PRT-{}", &digest[..24])
}

pub fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let clean: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if clean.is_empty() || clean.len() % 4 != 0 {
        return Err("Contenido base64 inválido.".into());
    }
    let mut out = Vec::with_capacity((clean.len() / 4) * 3);
    for chunk in clean.chunks_exact(4) {
        let mut vals = [0u8; 4];
        let mut pad = 0usize;
        for (i, &b) in chunk.iter().enumerate() {
            if b == b'=' {
                if i < 2 || (i == 2 && chunk[3] != b'=') {
                    return Err("Relleno base64 inválido.".into());
                }
                pad += 1;
                vals[i] = 0;
            } else {
                if pad > 0 {
                    return Err("Carácter base64 después de relleno.".into());
                }
                vals[i] = match b {
                    b'A'..=b'Z' => b - b'A',
                    b'a'..=b'z' => b - b'a' + 26,
                    b'0'..=b'9' => b - b'0' + 52,
                    b'+' => 62,
                    b'/' => 63,
                    _ => return Err("Carácter base64 inválido.".into()),
                };
            }
        }
        let n = ((vals[0] as u32) << 18)
            | ((vals[1] as u32) << 12)
            | ((vals[2] as u32) << 6)
            | (vals[3] as u32);
        out.push(((n >> 16) & 0xff) as u8);
        if pad < 2 {
            out.push(((n >> 8) & 0xff) as u8);
        }
        if pad < 1 {
            out.push((n & 0xff) as u8);
        }
    }
    Ok(out)
}

pub fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 63) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 63) as usize] as char
        } else {
            '='
        });
    }
    out
}

pub fn decode_photo_data_uri(
    raw: &str,
    original_name: &str,
) -> Result<(domain::PartPhoto, Vec<u8>), String> {
    let payload = if let Some(rest) = raw.strip_prefix("data:") {
        let (meta, data) = rest
            .split_once(',')
            .ok_or("Data URI de foto mal formado.")?;
        if !meta.ends_with(";base64") {
            return Err("La foto embebida debe usar codificación base64.".into());
        }
        data
    } else {
        raw
    };
    let bytes = decode_base64(payload)?;
    if bytes.is_empty() || bytes.len() > MAX_PHOTO_BYTES {
        return Err("La foto debe contener datos y no superar 10 MB.".into());
    }
    let ext = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        "png"
    } else if bytes.starts_with(b"\xff\xd8\xff") {
        "jpg"
    } else {
        return Err("Solo se admiten fotos PNG o JPG con contenido válido.".into());
    };
    let sha256 = store::hash(&bytes);
    let safe_name = original_name
        .trim()
        .replace(['/', '\\', ':'], "_");
    Ok((
        domain::PartPhoto {
            sha256,
            ext: ext.into(),
            size: bytes.len() as u64,
            original_name: if safe_name.is_empty() {
                format!("photo.{ext}")
            } else {
                safe_name
            },
        },
        bytes,
    ))
}

fn parse_rfc4180_csv(input: &str) -> Result<Vec<Vec<String>>, String> {
    let text = input.strip_prefix('\u{feff}').unwrap_or(input);
    let mut rows: Vec<Vec<String>> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(c);
            }
        } else {
            match c {
                '"' if field.is_empty() => in_quotes = true,
                ',' => {
                    row.push(std::mem::take(&mut field));
                }
                '\r' => {
                    if chars.peek() == Some(&'\n') {
                        chars.next();
                    }
                    row.push(std::mem::take(&mut field));
                    rows.push(std::mem::take(&mut row));
                }
                '\n' => {
                    row.push(std::mem::take(&mut field));
                    rows.push(std::mem::take(&mut row));
                }
                _ => field.push(c),
            }
        }
    }
    if in_quotes {
        return Err("CSV inválido: comillas sin cerrar.".into());
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        rows.push(row);
    }
    Ok(rows)
}

fn csv_escape(value: &str) -> String {
    if value.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_string()
    }
}

pub fn export_csv(schedule: &domain::PartsSchedule) -> String {
    let mut out = String::from("\u{feff}");
    let mut headers: Vec<String> = vec!["part_number".into(), "name".into(), "model".into()];
    for attr in &schedule.attribute_definitions {
        headers.push(attr.key.clone());
    }
    for stage in &schedule.stage_definitions {
        headers.push(stage.key.clone());
    }
    out.push_str(
        &headers
            .iter()
            .map(|h| csv_escape(h))
            .collect::<Vec<_>>()
            .join(","),
    );
    out.push_str("\r\n");
    for part in &schedule.parts {
        let attr_map: HashMap<&str, &str> = part
            .attributes
            .iter()
            .map(|a| (a.key.as_str(), a.value.as_str()))
            .collect();
        let ms_map: HashMap<&str, &str> = part
            .milestones
            .iter()
            .map(|m| (m.stage_key.as_str(), m.date.as_str()))
            .collect();
        let mut cells = Vec::with_capacity(headers.len());
        cells.push(csv_escape(&part.part_number));
        cells.push(csv_escape(&part.name));
        cells.push(csv_escape(&part.model));
        for attr in &schedule.attribute_definitions {
            cells.push(csv_escape(attr_map.get(attr.key.as_str()).copied().unwrap_or("")));
        }
        for stage in &schedule.stage_definitions {
            cells.push(csv_escape(ms_map.get(stage.key.as_str()).copied().unwrap_or("")));
        }
        out.push_str(&cells.join(","));
        out.push_str("\r\n");
    }
    out
}

pub fn template_csv(existing: Option<&domain::PartsSchedule>) -> String {
    let attrs = existing
        .map(|s| s.attribute_definitions.clone())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(standard_attribute_definitions);
    let stages = existing
        .map(|s| s.stage_definitions.clone())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(standard_stage_definitions);
    let empty = domain::PartsSchedule {
        source: domain::PartsScheduleSource {
            file_name: "template.csv".into(),
            sheet_name: None,
            snapshot_date: None,
            profile: STANDARD_PROFILE.into(),
        },
        stage_definitions: stages,
        attribute_definitions: attrs,
        parts: vec![],
    };
    export_csv(&empty)
}

pub fn export_json(
    project_id: &str,
    schedule: &domain::PartsSchedule,
    embedded_photos: Option<&BTreeMap<String, String>>,
) -> Result<String, String> {
    let mut doc = serde_json::json!({
        "version": 1,
        "target_project": { "id": project_id },
        "schedule": schedule,
    });
    if let Some(photos) = embedded_photos {
        doc["embedded_photos"] = serde_json::json!(photos);
    }
    serde_json::to_string_pretty(&doc)
        .map_err(|e| format!("No se pudo serializar el cronograma de piezas: {e}"))
}

fn ensure_stage_def(
    defs: &mut Vec<domain::PartStageDefinition>,
    key: &str,
) -> String {
    let normalized = match key.trim() {
        "y" | "Y" | "col_y" | "tooling_arrival_y" => "tooling_arrival_y".to_string(),
        "u" | "U" | "col_u" | "tooling_arrival_u" => "tooling_arrival_u".to_string(),
        other => sanitize_key(other),
    };
    if !defs.iter().any(|d| d.key == normalized) {
        let order = defs.len() as u32;
        defs.push(domain::PartStageDefinition {
            key: normalized.clone(),
            label: humanize_key(&normalized),
            kind: domain::PartStageKind::Date,
            range_group: None,
            order,
        });
    }
    normalized
}

fn ensure_attr_def(
    defs: &mut Vec<domain::PartAttributeDefinition>,
    key: &str,
) -> String {
    let normalized = sanitize_key(key);
    if !defs.iter().any(|d| d.key == normalized) {
        let order = defs.len() as u32;
        defs.push(domain::PartAttributeDefinition {
            key: normalized.clone(),
            label: humanize_key(&normalized),
            group: domain::PartAttributeGroup::Spec,
            order,
        });
    }
    normalized
}

pub fn parse_and_preview(
    project_id: &str,
    expected_revision: Option<String>,
    existing: Option<&domain::PartsSchedule>,
    input: &PartsScheduleImportInput,
) -> Result<ParsedImport, String> {
    if input.file_name.trim().is_empty() {
        return Err("Indica el nombre del archivo a importar.".into());
    }
    let mut conflicts: Vec<PartsSchedulePreviewConflict> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    let mut photos: BTreeMap<String, (String, Vec<u8>)> = BTreeMap::new();

    let schedule = match input.format.as_str() {
        "json" => parse_json(project_id, existing, input, &mut conflicts, &mut warnings, &mut photos)?,
        "csv" => parse_csv(existing, input, &mut conflicts, &mut warnings)?,
        _ => return Err("Formato de importación no soportado (usa json o csv).".into()),
    };

    // Detect intra-file identity collisions
    let mut seen_ids: HashMap<String, Option<u32>> = HashMap::new();
    for part in &schedule.parts {
        if let Some(first_row) = seen_ids.insert(part.id.clone(), part.source_row) {
            conflicts.push(PartsSchedulePreviewConflict {
                code: "duplicate_identity".into(),
                source_row: part.source_row,
                part_id: Some(part.id.clone()),
                part_number: Some(part.part_number.clone()),
                message: format!(
                    "Colisión de identidad ({}) entre fila {} y fila {}.",
                    part.id,
                    first_row.map(|r| r.to_string()).unwrap_or_else(|| "?".into()),
                    part.source_row.map(|r| r.to_string()).unwrap_or_else(|| "?".into()),
                ),
            });
        }
    }

    let preview = build_preview(
        project_id,
        expected_revision,
        existing,
        &schedule,
        conflicts,
        warnings,
    );
    Ok(ParsedImport {
        schedule,
        photos,
        preview,
    })
}

fn parse_json(
    project_id: &str,
    existing: Option<&domain::PartsSchedule>,
    input: &PartsScheduleImportInput,
    conflicts: &mut Vec<PartsSchedulePreviewConflict>,
    warnings: &mut Vec<String>,
    photos: &mut BTreeMap<String, (String, Vec<u8>)>,
) -> Result<domain::PartsSchedule, String> {
    let text = input.content.strip_prefix('\u{feff}').unwrap_or(&input.content);
    let value: serde_json::Value = match serde_json::from_str(text) {
        Ok(v) => v,
        Err(e) => {
            conflicts.push(PartsSchedulePreviewConflict {
                code: "invalid_format".into(),
                source_row: None,
                part_id: None,
                part_number: None,
                message: format!("JSON inválido: {e}"),
            });
            return Ok(empty_schedule(&input.file_name));
        }
    };
    let Some(root) = value.as_object() else {
        conflicts.push(PartsSchedulePreviewConflict {
            code: "invalid_format".into(),
            source_row: None,
            part_id: None,
            part_number: None,
            message: "El archivo JSON debe ser un objeto.".into(),
        });
        return Ok(empty_schedule(&input.file_name));
    };

    // Check target_project.id mismatch if present
    if let Some(target_id) = root
        .get("target_project")
        .and_then(|v| v.get("id"))
        .and_then(|v| v.as_str())
    {
        if !target_id.trim().is_empty() && target_id != project_id {
            conflicts.push(PartsSchedulePreviewConflict {
                code: "wrong_project".into(),
                source_row: None,
                part_id: None,
                part_number: None,
                message: format!(
                    "El paquete pertenece al proyecto {target_id}, distinto al proyecto abierto ({project_id})."
                ),
            });
        }
    }

    let embedded_map = root
        .get("embedded_photos")
        .and_then(|v| v.as_object());

    // Case A: Canonical export / canonical PartsSchedule
    let canonical_node = root.get("schedule").or_else(|| {
        if root.contains_key("stage_definitions") && root.contains_key("attribute_definitions") {
            Some(&value)
        } else {
            None
        }
    });
    if let Some(sched_val) = canonical_node {
        let mut sched: domain::PartsSchedule = match serde_json::from_value(sched_val.clone()) {
            Ok(s) => s,
            Err(e) => {
                conflicts.push(PartsSchedulePreviewConflict {
                    code: "invalid_format".into(),
                    source_row: None,
                    part_id: None,
                    part_number: None,
                    message: format!("Estructura canónica de cronograma inválida: {e}"),
                });
                return Ok(empty_schedule(&input.file_name));
            }
        };
        if let Some(map) = embedded_map {
            for part in &mut sched.parts {
                if let Some(photo) = &mut part.photo {
                    let raw = map
                        .get(&photo.sha256)
                        .or_else(|| map.get(&photo.original_name))
                        .and_then(|v| v.as_str());
                    if let Some(data_uri) = raw {
                        match decode_photo_data_uri(data_uri, &photo.original_name) {
                            Ok((decoded_meta, bytes)) => {
                                if decoded_meta.sha256 != photo.sha256 {
                                    conflicts.push(PartsSchedulePreviewConflict {
                                        code: "invalid_photo".into(),
                                        source_row: part.source_row,
                                        part_id: Some(part.id.clone()),
                                        part_number: Some(part.part_number.clone()),
                                        message: format!(
                                            "La foto {} no coincide con el SHA-256 declarado.",
                                            photo.original_name
                                        ),
                                    });
                                } else {
                                    photos.insert(decoded_meta.sha256.clone(), (decoded_meta.ext.clone(), bytes));
                                    *photo = decoded_meta;
                                }
                            }
                            Err(err) => conflicts.push(PartsSchedulePreviewConflict {
                                code: "invalid_photo".into(),
                                source_row: part.source_row,
                                part_id: Some(part.id.clone()),
                                part_number: Some(part.part_number.clone()),
                                message: format!("Foto inválida ({}): {err}", photo.original_name),
                            }),
                        }
                    }
                }
            }
        }
        for part in &sched.parts {
            for ms in &part.milestones {
                if !valid_iso_date(&ms.date) {
                    conflicts.push(PartsSchedulePreviewConflict {
                        code: "invalid_date".into(),
                        source_row: part.source_row,
                        part_id: Some(part.id.clone()),
                        part_number: Some(part.part_number.clone()),
                        message: format!("Fecha inválida en etapa {}: {}", ms.stage_key, ms.date),
                    });
                }
            }
        }
        return Ok(sched);
    }

    // Case B: Pilot JSON format (EasyFAB-Jetsky-MIH-datos-piloto.json)
    let Some(raw_parts) = root.get("parts").and_then(|v| v.as_array()) else {
        conflicts.push(PartsSchedulePreviewConflict {
            code: "invalid_format".into(),
            source_row: None,
            part_id: None,
            part_number: None,
            message: "El archivo JSON no contiene un arreglo 'parts' ni 'schedule'.".into(),
        });
        return Ok(empty_schedule(&input.file_name));
    };

    let mut stage_defs = standard_stage_definitions();
    let mut attr_defs = standard_attribute_definitions();
    let src_obj = root.get("source").and_then(|v| v.as_object());
    let snapshot_raw = src_obj
        .and_then(|s| s.get("snapshot"))
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let snapshot_date = match snapshot_raw {
        Some(d) if valid_iso_date(d) => Some(d.to_string()),
        Some(d) => {
            warnings.push(format!("Fecha de snapshot ignorada por formato inválido: {d}"));
            None
        }
        None => None,
    };
    let source = domain::PartsScheduleSource {
        file_name: src_obj
            .and_then(|s| s.get("file"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(&input.file_name)
            .to_string(),
        sheet_name: src_obj
            .and_then(|s| s.get("sheet"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        snapshot_date,
        profile: JETSKY_PROFILE.into(),
    };

    let existing_by_id: HashMap<&str, &domain::PartScheduleItem> = existing
        .map(|s| s.parts.iter().map(|p| (p.id.as_str(), p)).collect())
        .unwrap_or_default();

    let mut parts = Vec::with_capacity(raw_parts.len());
    for (idx, item) in raw_parts.iter().enumerate() {
        let Some(obj) = item.as_object() else {
            conflicts.push(PartsSchedulePreviewConflict {
                code: "invalid_format".into(),
                source_row: Some((idx + 2) as u32),
                part_id: None,
                part_number: None,
                message: format!("Elemento #{idx} de 'parts' no es un objeto."),
            });
            continue;
        };
        let source_row = obj
            .get("source_row")
            .and_then(|v| v.as_u64())
            .and_then(|n| u32::try_from(n).ok())
            .or(Some((idx + 2) as u32));
        let part_number = obj
            .get("part_number")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let name = obj
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let model = obj
            .get("model")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if name.is_empty() {
            conflicts.push(PartsSchedulePreviewConflict {
                code: "invalid_format".into(),
                source_row,
                part_id: None,
                part_number: Some(part_number),
                message: "La pieza requiere un nombre no vacío.".into(),
            });
            continue;
        }
        let part_id = obj
            .get("id")
            .and_then(|v| v.as_str())
            .filter(|s| valid_id(s))
            .map(|s| s.to_string())
            .unwrap_or_else(|| stable_part_id(&part_number, &name, &model));

        // Attributes
        let mut attr_values: BTreeMap<String, String> = BTreeMap::new();
        if let Some(details) = obj.get("details").and_then(|v| v.as_object()) {
            for (k, v) in details {
                let key = ensure_attr_def(&mut attr_defs, k);
                if key.is_empty() {
                    continue;
                }
                let text_val = v.as_str().unwrap_or("").to_string();
                attr_values.insert(key, text_val);
            }
        }
        let attributes: Vec<domain::PartAttribute> = attr_defs
            .iter()
            .filter_map(|def| {
                let val = attr_values.get(&def.key)?;
                if val.is_empty() {
                    None
                } else {
                    Some(domain::PartAttribute {
                        key: def.key.clone(),
                        value: val.clone(),
                    })
                }
            })
            .collect();

        // Milestones
        let mut ms_values: BTreeMap<String, String> = BTreeMap::new();
        if let Some(dates) = obj.get("planned_dates").and_then(|v| v.as_object()) {
            for (k, v) in dates {
                let stage_key = ensure_stage_def(&mut stage_defs, k);
                if stage_key.is_empty() {
                    continue;
                }
                let raw_date = match v {
                    serde_json::Value::Null => "",
                    serde_json::Value::String(s) => s.trim(),
                    _ => {
                        conflicts.push(PartsSchedulePreviewConflict {
                            code: "invalid_date".into(),
                            source_row,
                            part_id: Some(part_id.clone()),
                            part_number: Some(part_number.clone()),
                            message: format!("Fecha inválida en etapa {stage_key}."),
                        });
                        continue;
                    }
                };
                if raw_date.is_empty() {
                    continue;
                }
                if !valid_iso_date(raw_date) {
                    conflicts.push(PartsSchedulePreviewConflict {
                        code: "invalid_date".into(),
                        source_row,
                        part_id: Some(part_id.clone()),
                        part_number: Some(part_number.clone()),
                        message: format!("Fecha inválida en etapa {stage_key}: {raw_date}"),
                    });
                    continue;
                }
                ms_values.insert(stage_key, raw_date.to_string());
            }
        }
        let milestones: Vec<domain::PartMilestone> = stage_defs
            .iter()
            .filter_map(|def| {
                let date = ms_values.get(&def.key)?;
                Some(domain::PartMilestone {
                    stage_key: def.key.clone(),
                    date: date.clone(),
                })
            })
            .collect();

        // Photo
        let photo_ref = obj
            .get("photo_ref")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty());
        let photo = if let Some(ref_name) = photo_ref {
            match embedded_map.and_then(|m| m.get(ref_name)).and_then(|v| v.as_str()) {
                Some(data_uri) => match decode_photo_data_uri(data_uri, ref_name) {
                    Ok((meta, bytes)) => {
                        photos.insert(meta.sha256.clone(), (meta.ext.clone(), bytes));
                        Some(meta)
                    }
                    Err(err) => {
                        conflicts.push(PartsSchedulePreviewConflict {
                            code: "invalid_photo".into(),
                            source_row,
                            part_id: Some(part_id.clone()),
                            part_number: Some(part_number.clone()),
                            message: format!("Foto {ref_name} inválida: {err}"),
                        });
                        None
                    }
                },
                None => {
                    conflicts.push(PartsSchedulePreviewConflict {
                        code: "invalid_photo".into(),
                        source_row,
                        part_id: Some(part_id.clone()),
                        part_number: Some(part_number.clone()),
                        message: format!("Falta la foto embebida referenciada: {ref_name}"),
                    });
                    None
                }
            }
        } else {
            // If photo_ref is explicitly null in JSON, do not inherit unless omitted
            if obj.contains_key("photo_ref") {
                None
            } else {
                existing_by_id
                    .get(part_id.as_str())
                    .and_then(|p| p.photo.clone())
            }
        };

        parts.push(domain::PartScheduleItem {
            id: part_id,
            part_number,
            name,
            model,
            source_row,
            attributes,
            milestones,
            photo,
        });
    }

    Ok(domain::PartsSchedule {
        source,
        stage_definitions: stage_defs,
        attribute_definitions: attr_defs,
        parts,
    })
}

fn parse_csv(
    existing: Option<&domain::PartsSchedule>,
    input: &PartsScheduleImportInput,
    conflicts: &mut Vec<PartsSchedulePreviewConflict>,
    warnings: &mut Vec<String>,
) -> Result<domain::PartsSchedule, String> {
    let rows = match parse_rfc4180_csv(&input.content) {
        Ok(r) => r,
        Err(err) => {
            conflicts.push(PartsSchedulePreviewConflict {
                code: "invalid_format".into(),
                source_row: None,
                part_id: None,
                part_number: None,
                message: err,
            });
            return Ok(empty_schedule(&input.file_name));
        }
    };
    if rows.is_empty() {
        conflicts.push(PartsSchedulePreviewConflict {
            code: "invalid_format".into(),
            source_row: None,
            part_id: None,
            part_number: None,
            message: "El archivo CSV está vacío.".into(),
        });
        return Ok(empty_schedule(&input.file_name));
    }

    let mut stage_defs = existing
        .map(|s| s.stage_definitions.clone())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(standard_stage_definitions);
    let mut attr_defs = existing
        .map(|s| s.attribute_definitions.clone())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(standard_attribute_definitions);
    // Ensure standard stages/attributes are recognized even if existing had a subset
    for s in standard_stage_definitions() {
        if !stage_defs.iter().any(|d| d.key == s.key) {
            let mut item = s;
            item.order = stage_defs.len() as u32;
            stage_defs.push(item);
        }
    }
    for a in standard_attribute_definitions() {
        if !attr_defs.iter().any(|d| d.key == a.key) {
            let mut item = a;
            item.order = attr_defs.len() as u32;
            attr_defs.push(item);
        }
    }

    let known_stage_keys: HashSet<String> = stage_defs.iter().map(|s| s.key.clone()).collect();
    let header_row = &rows[0];

    enum ColKind {
        PartId,
        PartNumber,
        Name,
        Model,
        SourceRow,
        Stage(String),
        Attr(String),
        Ignore,
    }

    let mut columns: Vec<ColKind> = Vec::with_capacity(header_row.len());
    let mut has_name_col = false;
    for raw_header in header_row {
        let trimmed = raw_header.trim();
        let lowered = trimmed.to_ascii_lowercase();
        let kind = match lowered.as_str() {
            "" => ColKind::Ignore,
            "part_id" | "id" => ColKind::PartId,
            "part_number" | "part no" | "part_no" => ColKind::PartNumber,
            "name" | "part_name" | "part name" => {
                has_name_col = true;
                ColKind::Name
            }
            "model" => ColKind::Model,
            "source_row" => ColKind::SourceRow,
            _ => {
                if let Some(rest) = lowered
                    .strip_prefix("stage:")
                    .or_else(|| lowered.strip_prefix("date:"))
                {
                    let key = ensure_stage_def(&mut stage_defs, rest);
                    if key.is_empty() {
                        ColKind::Ignore
                    } else {
                        ColKind::Stage(key)
                    }
                } else {
                    let key = sanitize_key(trimmed);
                    if known_stage_keys.contains(&key) {
                        ColKind::Stage(key)
                    } else if !key.is_empty() {
                        let attr_key = ensure_attr_def(&mut attr_defs, &key);
                        ColKind::Attr(attr_key)
                    } else {
                        ColKind::Ignore
                    }
                }
            }
        };
        columns.push(kind);
    }

    if !has_name_col {
        conflicts.push(PartsSchedulePreviewConflict {
            code: "invalid_format".into(),
            source_row: Some(1),
            part_id: None,
            part_number: None,
            message: "El CSV requiere la columna obligatoria 'name'.".into(),
        });
        return Ok(empty_schedule(&input.file_name));
    }

    let existing_by_id: HashMap<&str, &domain::PartScheduleItem> = existing
        .map(|s| s.parts.iter().map(|p| (p.id.as_str(), p)).collect())
        .unwrap_or_default();

    let mut parts = Vec::new();
    for (idx, row) in rows.iter().enumerate().skip(1) {
        if row.iter().all(|c| c.trim().is_empty()) {
            continue;
        }
        let default_row = (idx + 1) as u32;
        let mut explicit_id: Option<String> = None;
        let mut part_number = String::new();
        let mut name = String::new();
        let mut model = String::new();
        let mut source_row = Some(default_row);
        let mut attr_values: BTreeMap<String, String> = BTreeMap::new();
        let mut ms_values: BTreeMap<String, String> = BTreeMap::new();

        for (col_idx, col_kind) in columns.iter().enumerate() {
            let cell = row.get(col_idx).map(String::as_str).unwrap_or("");
            match col_kind {
                ColKind::PartId => {
                    let t = cell.trim();
                    if !t.is_empty() && valid_id(t) {
                        explicit_id = Some(t.to_string());
                    }
                }
                ColKind::PartNumber => part_number = cell.trim().to_string(),
                ColKind::Name => name = cell.trim().to_string(),
                ColKind::Model => model = cell.to_string(),
                ColKind::SourceRow => {
                    if let Ok(n) = cell.trim().parse::<u32>() {
                        if n >= 1 {
                            source_row = Some(n);
                        }
                    }
                }
                ColKind::Attr(key) => {
                    if !cell.is_empty() {
                        attr_values.insert(key.clone(), cell.to_string());
                    }
                }
                ColKind::Stage(stage_key) => {
                    let trimmed = cell.trim();
                    if !trimmed.is_empty() {
                        ms_values.insert(stage_key.clone(), trimmed.to_string());
                    }
                }
                ColKind::Ignore => {}
            }
        }

        if name.is_empty() {
            conflicts.push(PartsSchedulePreviewConflict {
                code: "invalid_format".into(),
                source_row,
                part_id: None,
                part_number: Some(part_number),
                message: format!("Fila {} sin nombre de pieza.", default_row),
            });
            continue;
        }

        let part_id = explicit_id
            .unwrap_or_else(|| stable_part_id(&part_number, &name, &model));

        let mut milestones = Vec::new();
        for stage in &stage_defs {
            if let Some(raw_date) = ms_values.get(&stage.key) {
                if !valid_iso_date(raw_date) {
                    conflicts.push(PartsSchedulePreviewConflict {
                        code: "invalid_date".into(),
                        source_row,
                        part_id: Some(part_id.clone()),
                        part_number: Some(part_number.clone()),
                        message: format!(
                            "Fecha inválida en fila {}, etapa {}: {}",
                            default_row, stage.key, raw_date
                        ),
                    });
                } else {
                    milestones.push(domain::PartMilestone {
                        stage_key: stage.key.clone(),
                        date: raw_date.clone(),
                    });
                }
            }
        }

        let attributes: Vec<domain::PartAttribute> = attr_defs
            .iter()
            .filter_map(|def| {
                let val = attr_values.get(&def.key)?;
                if val.is_empty() {
                    None
                } else {
                    Some(domain::PartAttribute {
                        key: def.key.clone(),
                        value: val.clone(),
                    })
                }
            })
            .collect();

        // Preserve existing photo on CSV round-trip
        let photo = existing_by_id
            .get(part_id.as_str())
            .and_then(|p| p.photo.clone());

        parts.push(domain::PartScheduleItem {
            id: part_id,
            part_number,
            name,
            model,
            source_row,
            attributes,
            milestones,
            photo,
        });
    }

    if parts.is_empty() && conflicts.is_empty() {
        warnings.push("El archivo CSV no contiene filas de piezas.".into());
    }

    Ok(domain::PartsSchedule {
        source: domain::PartsScheduleSource {
            file_name: input.file_name.trim().to_string(),
            sheet_name: None,
            snapshot_date: None,
            profile: existing
                .map(|s| s.source.profile.clone())
                .unwrap_or_else(|| STANDARD_PROFILE.into()),
        },
        stage_definitions: stage_defs,
        attribute_definitions: attr_defs,
        parts,
    })
}

fn empty_schedule(file_name: &str) -> domain::PartsSchedule {
    domain::PartsSchedule {
        source: domain::PartsScheduleSource {
            file_name: file_name.trim().to_string(),
            sheet_name: None,
            snapshot_date: None,
            profile: STANDARD_PROFILE.into(),
        },
        stage_definitions: standard_stage_definitions(),
        attribute_definitions: standard_attribute_definitions(),
        parts: vec![],
    }
}

fn diff_part_fields(
    old: &domain::PartScheduleItem,
    new: &domain::PartScheduleItem,
) -> Vec<String> {
    let mut changed = Vec::new();
    if old.part_number != new.part_number {
        changed.push("part_number".into());
    }
    if old.name != new.name {
        changed.push("name".into());
    }
    if old.model != new.model {
        changed.push("model".into());
    }
    if old.attributes != new.attributes {
        changed.push("attributes".into());
    }
    if old.milestones != new.milestones {
        changed.push("milestones".into());
    }
    if old.photo != new.photo {
        changed.push("photo".into());
    }
    changed
}

fn build_preview(
    project_id: &str,
    expected_revision: Option<String>,
    existing: Option<&domain::PartsSchedule>,
    incoming: &domain::PartsSchedule,
    conflicts: Vec<PartsSchedulePreviewConflict>,
    warnings: Vec<String>,
) -> PartsSchedulePreview {
    let existing_map: HashMap<&str, &domain::PartScheduleItem> = existing
        .map(|s| s.parts.iter().map(|p| (p.id.as_str(), p)).collect())
        .unwrap_or_default();
    let incoming_ids: HashSet<&str> = incoming.parts.iter().map(|p| p.id.as_str()).collect();

    let mut changes = Vec::new();
    let mut added = 0usize;
    let mut updated = 0usize;
    let mut unchanged = 0usize;
    let mut removed = 0usize;

    for part in &incoming.parts {
        if let Some(old) = existing_map.get(part.id.as_str()) {
            let diff = diff_part_fields(old, part);
            if diff.is_empty() {
                unchanged += 1;
                changes.push(PartsSchedulePreviewChange {
                    part_id: part.id.clone(),
                    part_number: part.part_number.clone(),
                    name: part.name.clone(),
                    source_row: part.source_row,
                    status: "unchanged".into(),
                    changed_fields: vec![],
                });
            } else {
                updated += 1;
                changes.push(PartsSchedulePreviewChange {
                    part_id: part.id.clone(),
                    part_number: part.part_number.clone(),
                    name: part.name.clone(),
                    source_row: part.source_row,
                    status: "updated".into(),
                    changed_fields: diff,
                });
            }
        } else {
            added += 1;
            changes.push(PartsSchedulePreviewChange {
                part_id: part.id.clone(),
                part_number: part.part_number.clone(),
                name: part.name.clone(),
                source_row: part.source_row,
                status: "added".into(),
                changed_fields: vec![],
            });
        }
    }

    if let Some(old_schedule) = existing {
        for old_part in &old_schedule.parts {
            if !incoming_ids.contains(old_part.id.as_str()) {
                removed += 1;
                changes.push(PartsSchedulePreviewChange {
                    part_id: old_part.id.clone(),
                    part_number: old_part.part_number.clone(),
                    name: old_part.name.clone(),
                    source_row: old_part.source_row,
                    status: "removed".into(),
                    changed_fields: vec![],
                });
            }
        }
    }

    let total_parts = incoming.parts.len();
    let parts_with_dates = incoming
        .parts
        .iter()
        .filter(|p| !p.milestones.is_empty())
        .count();
    let valid_dates: usize = incoming.parts.iter().map(|p| p.milestones.len()).sum();
    let parts_with_photos = incoming.parts.iter().filter(|p| p.photo.is_some()).count();
    let total_date_slots = total_parts.saturating_mul(incoming.stage_definitions.len());
    let empty_date_cells = total_date_slots.saturating_sub(valid_dates);

    let can_apply = conflicts.is_empty();
    let is_noop = can_apply
        && existing.is_some()
        && added == 0
        && updated == 0
        && removed == 0;

    PartsSchedulePreview {
        project_id: project_id.into(),
        expected_revision,
        source: incoming.source.clone(),
        total_parts,
        parts_with_dates,
        valid_dates,
        parts_with_photos,
        empty_date_cells,
        added,
        updated,
        unchanged,
        removed,
        conflicts,
        changes,
        warnings,
        can_apply,
        is_noop,
    }
}

pub struct MaterializedPlan {
    pub commitment: domain::Commitment,
    pub commitment_changed: bool,
    pub activities_to_upsert: Vec<domain::Activity>,
    pub needs_sync: bool,
}

pub fn build_materialization(
    schedule: &domain::PartsSchedule,
    current_commitment: &domain::Commitment,
    existing_activities: &[domain::Activity],
) -> MaterializedPlan {
    let stage_labels: HashMap<&str, &str> = schedule
        .stage_definitions
        .iter()
        .map(|s| (s.key.as_str(), s.label.as_str()))
        .collect();

    let mut min_date: Option<&str> = None;
    let mut max_date: Option<&str> = None;
    for part in &schedule.parts {
        for ms in &part.milestones {
            let d = ms.date.as_str();
            if min_date.is_none_or(|cur| d < cur) {
                min_date = Some(d);
            }
            if max_date.is_none_or(|cur| d > cur) {
                max_date = Some(d);
            }
        }
    }

    let new_start = match min_date {
        Some(d) if d < current_commitment.start_date.as_str() => d.to_string(),
        _ => current_commitment.start_date.clone(),
    };
    let new_target = match max_date {
        Some(d) if d > current_commitment.target_date.as_str() => d.to_string(),
        _ => current_commitment.target_date.clone(),
    };

    let existing_deliv_map: HashMap<&str, &domain::Deliverable> = current_commitment
        .deliverables
        .iter()
        .map(|d| (d.id.as_str(), d))
        .collect();
    let existing_act_map: HashMap<&str, &domain::Activity> = existing_activities
        .iter()
        .map(|a| (a.id.as_str(), a))
        .collect();

    let mut desired_part_deliverables: HashMap<&str, domain::Deliverable> = HashMap::new();
    let mut activities_to_upsert: Vec<domain::Activity> = Vec::new();
    let default_responsible = current_commitment
        .engineer_ids
        .first()
        .cloned()
        .unwrap_or_default();

    for part in &schedule.parts {
        let title = if part.part_number.trim().is_empty() {
            part.name.trim().to_string()
        } else {
            format!("{} · {}", part.part_number.trim(), part.name.trim())
        };
        let due_date = part
            .milestones
            .iter()
            .map(|m| m.date.as_str())
            .max()
            .map(str::to_string)
            .unwrap_or_else(|| new_target.clone());
        let criteria = existing_deliv_map
            .get(part.id.as_str())
            .map(|d| d.criteria.clone())
            .unwrap_or_else(|| {
                vec![domain::Criterion {
                    id: format!("crit_{}", part.id),
                    description: "Validación de pieza / Part validation".into(),
                    evidence_required: false,
                }]
            });
        desired_part_deliverables.insert(
            part.id.as_str(),
            domain::Deliverable {
                id: part.id.clone(),
                title,
                due_date,
                criteria,
            },
        );

        let os_start = part
            .milestones
            .iter()
            .find(|m| m.stage_key == "os_start")
            .map(|m| m.date.as_str());
        let os_finish = part
            .milestones
            .iter()
            .find(|m| m.stage_key == "os_finish")
            .map(|m| m.date.as_str());
        let merge_os = matches!((os_start, os_finish), (Some(s), Some(f)) if s <= f);

        let mut desired_acts: Vec<(String, String, String, String)> = Vec::new();
        if let (Some(s), Some(f)) = (os_start, os_finish) {
            if merge_os {
                desired_acts.push((
                    format!("{}_os", part.id),
                    "OS and jig preparation".into(),
                    s.to_string(),
                    f.to_string(),
                ));
            }
        }
        for ms in &part.milestones {
            if merge_os && (ms.stage_key == "os_start" || ms.stage_key == "os_finish") {
                continue;
            }
            let act_id = format!("{}_{}", part.id, ms.stage_key);
            let label = stage_labels
                .get(ms.stage_key.as_str())
                .copied()
                .unwrap_or(ms.stage_key.as_str())
                .to_string();
            desired_acts.push((act_id, label, ms.date.clone(), ms.date.clone()));
        }

        for (act_id, act_title, forecast_start, forecast_due) in desired_acts {
            if let Some(old) = existing_act_map.get(act_id.as_str()) {
                if old.deliverable_id != part.id
                    || old.title != act_title
                    || old.forecast_start != forecast_start
                    || old.forecast_due != forecast_due
                {
                    let mut updated = (*old).clone();
                    updated.deliverable_id = part.id.clone();
                    updated.title = act_title;
                    updated.forecast_start = forecast_start;
                    updated.forecast_due = forecast_due;
                    activities_to_upsert.push(updated);
                }
            } else {
                activities_to_upsert.push(domain::Activity {
                    id: act_id,
                    deliverable_id: part.id.clone(),
                    title: act_title,
                    responsible_id: default_responsible.clone(),
                    forecast_start,
                    forecast_due,
                    dependency_ids: vec![],
                    status: domain::ActivityStatus::NotStarted,
                    progress: 0,
                    at_risk: false,
                    hours_spent: None,
                    note: None,
                });
            }
        }
    }

    // Preserve existing deliverables in order (updating part deliverables in place),
    // then append newly introduced part deliverables.
    let mut new_deliverables: Vec<domain::Deliverable> = Vec::new();
    let mut placed_ids: HashSet<String> = HashSet::new();
    for existing in &current_commitment.deliverables {
        if let Some(updated) = desired_part_deliverables.get(existing.id.as_str()) {
            new_deliverables.push(updated.clone());
            placed_ids.insert(existing.id.clone());
        } else {
            new_deliverables.push(existing.clone());
        }
    }
    for part in &schedule.parts {
        if !placed_ids.contains(&part.id) {
            if let Some(deliv) = desired_part_deliverables.get(part.id.as_str()) {
                new_deliverables.push(deliv.clone());
                placed_ids.insert(part.id.clone());
            }
        }
    }

    let commitment_changed = new_start != current_commitment.start_date
        || new_target != current_commitment.target_date
        || new_deliverables != current_commitment.deliverables;

    let mut commitment = current_commitment.clone();
    if commitment_changed {
        commitment.revision = crate::auth::revision();
        commitment.start_date = new_start;
        commitment.target_date = new_target;
        commitment.deliverables = new_deliverables;
    }

    let needs_sync = commitment_changed || !activities_to_upsert.is_empty();
    MaterializedPlan {
        commitment,
        commitment_changed,
        activities_to_upsert,
        needs_sync,
    }
}

/// Overlay live activity forecast dates back onto a PartsSchedule for SSOT export.
pub fn overlay_activity_dates(
    schedule: &domain::PartsSchedule,
    activities: &[domain::Activity],
) -> domain::PartsSchedule {
    let act_map: HashMap<&str, &domain::Activity> = activities
        .iter()
        .map(|a| (a.id.as_str(), a))
        .collect();
    let mut out = schedule.clone();
    for part in &mut out.parts {
        let mut ms_map: BTreeMap<String, String> = part
            .milestones
            .iter()
            .map(|m| (m.stage_key.clone(), m.date.clone()))
            .collect();
        let os_id = format!("{}_os", part.id);
        if let Some(os_act) = act_map.get(os_id.as_str()) {
            ms_map.insert("os_start".into(), os_act.forecast_start.clone());
            ms_map.insert("os_finish".into(), os_act.forecast_due.clone());
        }
        for stage in &out.stage_definitions {
            let act_id = format!("{}_{}", part.id, stage.key);
            if let Some(act) = act_map.get(act_id.as_str()) {
                ms_map.insert(stage.key.clone(), act.forecast_due.clone());
            }
        }
        part.milestones = out
            .stage_definitions
            .iter()
            .filter_map(|def| {
                ms_map.get(&def.key).map(|date| domain::PartMilestone {
                    stage_key: def.key.clone(),
                    date: date.clone(),
                })
            })
            .collect();
    }
    out
}
