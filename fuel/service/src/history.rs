//! Indexed reads only. The pinned events+1.sqlQuery returns I-JSON bytes.
//! Read each row straight into its declared type, including nested records.
//! Events still controls access to its indexes and the service keeps its
//! existing PSSZ events, actions and tables.
use psibase::{pql::WithBlockContext, AccountNumber, BlockTime, EventBlockInfo, ServiceWrapper};
use psio::{graphql::Connection, json::JsonText};

pub(crate) fn sql<T: JsonText>(query: String, params: Vec<String>) -> Result<Vec<T>, String> {
    let bytes = psibase::services::r_events::Wrapper::call()
        .sqlQuery(query, params.into_iter().map(Into::into).collect());
    psio::from_ijson(&bytes).map_err(|e| format!("invalid history rows: {e}"))
}

pub(crate) enum Feed {
    Disk(AccountNumber),
    Billed(AccountNumber),
    Usage,
}

pub(crate) fn with_block<T>(
    id: u64,
    block_num: Option<u32>,
    block_time: Option<BlockTime>,
    data: T,
) -> (String, WithBlockContext<T>) {
    (
        id.to_string(),
        WithBlockContext {
            block: EventBlockInfo {
                block_num,
                block_time,
            },
            data,
        },
    )
}

/// Disk history has a 1,000-row bound and reports the opposite cursor.
/// The other two feeds preserve EventQuery's limits and page flags.
pub(crate) fn page<T: JsonText, N>(
    feed: Feed,
    first: Option<i32>,
    last: Option<i32>,
    before: Option<String>,
    after: Option<String>,
    edge: impl Fn(T) -> Result<(String, N), String>,
) -> Result<Connection<N>, String> {
    if first.is_some() && last.is_some() {
        return Err("Cannot specify both 'first' and 'last'".into());
    }
    let disk = matches!(feed, Feed::Disk(_));
    let cursor = |text: Option<String>, name: &str| -> Result<Option<u64>, String> {
        match text.map(|t| t.parse::<u64>()) {
            Some(Ok(n)) => Ok(Some(n)),
            Some(Err(_)) if disk => Err(format!("'{name}' is not a cursor")),
            _ => Ok(None),
        }
    };
    let (before, after) = (cursor(before, "before")?, cursor(after, "after")?);
    let backwards = last.is_some();
    let count = match last.or(first) {
        value if disk => Some(value.unwrap_or(1000).clamp(0, 1000)),
        Some(n) if n < 0 || n == i32::MAX => return Err("history count out of range".into()),
        value => value,
    };

    // A block summary may be emitted several blocks after the block it
    // describes. Join its actual block start in this same indexed read.
    let (table, params) = match feed {
        Feed::Disk(account) | Feed::Billed(account) => ("billed", vec![account.to_string()]),
        Feed::Usage => ("block_summary", vec![]),
    };
    let mut query = if disk {
        format!("SELECT e.ROWID AS id, e.* FROM \"history.fuel.{table}\" e")
    } else {
        format!("SELECT e.ROWID AS id, e.*, m.blockNum AS emitted_block, m.blockTime AS emitted_time \
            FROM \"history.fuel.{table}\" e LEFT JOIN \"history.transact.blockStart\" m ON m.ROWID = (\
            SELECT ROWID FROM \"history.transact.blockStart\" WHERE ROWID <= e.ROWID ORDER BY ROWID DESC LIMIT 1)")
    };
    let mut filters = Vec::new();
    if !params.is_empty() {
        filters.push("e.account = ?".to_owned());
    }
    if disk {
        filters.push("e.disk_moved > 0".to_owned());
    }
    if let Some(id) = before {
        filters.push(format!("e.ROWID < {id}"));
    }
    if let Some(id) = after {
        filters.push(format!("e.ROWID > {id}"));
    }
    if !filters.is_empty() {
        query.push_str(" WHERE ");
        query.push_str(&filters.join(" AND "));
    }
    query.push_str(if backwards {
        " ORDER BY e.ROWID DESC"
    } else {
        " ORDER BY e.ROWID ASC"
    });
    if let Some(count) = count {
        query.push_str(&format!(" LIMIT {}", count + 1));
    }
    let mut rows: Vec<T> = sql(query, params)?;
    let count = count.map(|n| n as usize).unwrap_or(rows.len());
    let more = rows.len() > count;
    rows.truncate(count);
    if backwards {
        rows.reverse();
    }
    let edges = rows.into_iter().map(edge).collect::<Result<Vec<_>, _>>()?;
    Ok(Connection::new(
        edges,
        if backwards {
            more
        } else {
            disk && after.is_some()
        },
        if backwards {
            disk && before.is_some()
        } else {
            more
        },
    ))
}
