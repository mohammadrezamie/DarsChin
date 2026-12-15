use laravel::db::Transaction;

// Apply the exact reviewed SQLite reference schema, not a second schema.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    for statement in include_str!("../../../scripts/research/sqlite-student-plan-schema.sql").split(';') {
        if !statement.trim().is_empty() { tx.query(statement).statement().await?; }
    }
    Ok(())
}
