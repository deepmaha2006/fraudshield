use serde::Deserialize;
use serde_json::{Map, Value};

/// Cloudflare D1 HTTP client.
///
/// Wire format:
///   POST {url}/query
///   Authorization: Bearer {secret}
///   { "sql": "...", "params": [...] }
///
/// Response:
///   { "result": [ { "results": [...], "success": true, "meta": {} } ], "success": true }
#[derive(Clone)]
pub struct D1 {
    url: String,
    secret: String,
    client: reqwest::Client,
}

#[derive(Debug)]
pub enum D1Error {
    Http(reqwest::Error),
    Api(String),
}

impl std::fmt::Display for D1Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            D1Error::Http(e) => write!(f, "D1 HTTP error: {e}"),
            D1Error::Api(m) => write!(f, "D1 API error: {m}"),
        }
    }
}

impl From<reqwest::Error> for D1Error {
    fn from(e: reqwest::Error) -> Self { D1Error::Http(e) }
}

pub type D1Result<T> = Result<T, D1Error>;

impl D1 {
    pub fn from_env() -> Option<Self> {
        let url = std::env::var("D1_URL").ok().filter(|s| !s.is_empty())?;
        let secret = std::env::var("D1_SECRET").ok().filter(|s| !s.is_empty())?;
        Some(Self {
            url,
            secret,
            client: reqwest::Client::new(),
        })
    }

    pub async fn ping(&self) -> bool {
        let body = serde_json::json!({ "sql": "SELECT 1 AS ok", "params": [] });
        self.client
            .post(format!("{}/query", self.url))
            .bearer_auth(&self.secret)
            .json(&body)
            .send()
            .await
            .map(|r| r.status().is_success())
            .unwrap_or(false)
    }

    /// Execute a statement that returns rows.
    pub async fn query(
        &self,
        sql: &str,
        params: &[Value],
    ) -> D1Result<Vec<Map<String, Value>>> {
        let resp = self.send(sql, params).await?;
        Ok(resp)
    }

    /// Execute a statement that returns at most one row.
    pub async fn query_one(
        &self,
        sql: &str,
        params: &[Value],
    ) -> D1Result<Option<Map<String, Value>>> {
        let mut rows = self.query(sql, params).await?;
        Ok(rows.drain(..).next())
    }

    /// Execute a DML statement (INSERT / UPDATE / DELETE).
    /// Returns the number of rows affected.
    pub async fn execute(&self, sql: &str, params: &[Value]) -> D1Result<u64> {
        let body = serde_json::json!({ "sql": sql, "params": params });
        let raw: RawResponse = self
            .client
            .post(format!("{}/query", self.url))
            .bearer_auth(&self.secret)
            .json(&body)
            .send()
            .await?
            .json()
            .await?;

        if !raw.success {
            return Err(D1Error::Api(
                raw.errors
                    .into_iter()
                    .map(|e| e.to_string())
                    .collect::<Vec<_>>()
                    .join("; "),
            ));
        }

        Ok(raw
            .result
            .first()
            .and_then(|r| r.get("meta"))
            .and_then(|m| m.get("changes"))
            .and_then(|c| c.as_u64())
            .unwrap_or(0))
    }

    /// Returns the `last_insert_rowid` from the first result's meta.
    pub async fn insert_id(&self, sql: &str, params: &[Value]) -> D1Result<i64> {
        let body = serde_json::json!({ "sql": sql, "params": params });
        let raw: RawResponse = self
            .client
            .post(format!("{}/query", self.url))
            .bearer_auth(&self.secret)
            .json(&body)
            .send()
            .await?
            .json()
            .await?;

        if !raw.success {
            return Err(D1Error::Api("D1 error".into()));
        }

        Ok(raw
            .result
            .first()
            .and_then(|r| r.get("meta"))
            .and_then(|m| m.get("last_row_id"))
            .and_then(|v| v.as_i64())
            .unwrap_or(0))
    }

    /// Run multiple statements in a single round-trip.
    pub async fn batch(&self, stmts: &[(&str, &[Value])]) -> D1Result<Vec<Vec<Map<String, Value>>>> {
        let body: Vec<Value> = stmts
            .iter()
            .map(|(sql, params)| serde_json::json!({ "sql": sql, "params": params }))
            .collect();

        let raw: RawResponse = self
            .client
            .post(format!("{}/batch", self.url))
            .bearer_auth(&self.secret)
            .json(&body)
            .send()
            .await?
            .json()
            .await?;

        if !raw.success {
            return Err(D1Error::Api("D1 batch error".into()));
        }

        let mut out = Vec::new();
        for stmt_result in raw.result {
            let rows = stmt_result
                .get("results")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_object().cloned())
                        .collect::<Vec<_>>()
                })
                .unwrap_or_default();
            out.push(rows);
        }

        Ok(out)
    }

    async fn send(&self, sql: &str, params: &[Value]) -> D1Result<Vec<Map<String, Value>>> {
        let body = serde_json::json!({ "sql": sql, "params": params });
        let raw: RawResponse = self
            .client
            .post(format!("{}/query", self.url))
            .bearer_auth(&self.secret)
            .json(&body)
            .send()
            .await?
            .json()
            .await?;

        if !raw.success {
            return Err(D1Error::Api(
                raw.errors
                    .into_iter()
                    .map(|e| e.to_string())
                    .collect::<Vec<_>>()
                    .join("; "),
            ));
        }

        Ok(raw
            .result
            .first()
            .and_then(|r| r.get("results"))
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_object().cloned())
                    .collect()
            })
            .unwrap_or_default())
    }
}

pub async fn ping_opt(d1: Option<&D1>) -> bool {
    match d1 {
        Some(d) => d.ping().await,
        None => true, // no D1 configured: trust the proxied Node.js for DB health
    }
}

// ------------------------------------------------------------------ wire types

#[derive(Deserialize)]
struct RawResponse {
    success: bool,
    result: Vec<Value>,
    #[serde(default)]
    errors: Vec<Value>,
}
