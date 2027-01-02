use serde_json::{Map, Value};

use crate::d1::{D1, D1Error};

pub type DbResult<T> = Result<T, D1Error>;
pub type Row = Map<String, Value>;

/// Shared database handle.  Wraps the D1 HTTP client.
/// `None` when D1 is not configured — callers fall through to Node.js proxy.
#[derive(Clone)]
pub struct Db(D1);

impl Db {
    /// Initialise from environment variables.
    /// Returns `None` when D1_URL / D1_SECRET are not set.
    pub fn from_env() -> Option<Self> {
        D1::from_env().map(Self)
    }

    pub async fn query(&self, sql: &str, params: &[Value]) -> DbResult<Vec<Row>> {
        self.0.query(sql, params).await
    }

    pub async fn query_one(&self, sql: &str, params: &[Value]) -> DbResult<Option<Row>> {
        self.0.query_one(sql, params).await
    }

    pub async fn execute(&self, sql: &str, params: &[Value]) -> DbResult<u64> {
        self.0.execute(sql, params).await
    }

    pub async fn insert_id(&self, sql: &str, params: &[Value]) -> DbResult<i64> {
        self.0.insert_id(sql, params).await
    }

    pub async fn batch(&self, stmts: &[(&str, &[Value])]) -> DbResult<Vec<Vec<Row>>> {
        self.0.batch(stmts).await
    }
}

// ------------------------------------------------------------------ Row helpers

/// Get a string value from a row by column name.
pub fn col_str(row: &Row, key: &str) -> Option<String> {
    match row.get(key)? {
        Value::String(s) => Some(s.clone()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

/// Get an integer value from a row by column name.
pub fn col_i64(row: &Row, key: &str) -> Option<i64> {
    match row.get(key)? {
        Value::Number(n) => n.as_i64(),
        Value::String(s) => s.parse().ok(),
        _ => None,
    }
}

/// Get a float value from a row by column name.
pub fn col_f64(row: &Row, key: &str) -> Option<f64> {
    match row.get(key)? {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.parse().ok(),
        _ => None,
    }
}

/// Get a boolean value (stored as 0/1 integer) from a row.
pub fn col_bool(row: &Row, key: &str) -> bool {
    match row.get(key) {
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_i64().map(|n| n != 0).unwrap_or(false),
        _ => false,
    }
}
