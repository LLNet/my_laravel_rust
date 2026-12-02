use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("blocked_ips", |table| {
            table.id();
            table.ip_address("ip").unique();
            table.string("reason");
            table.integer("hits").default(0);
            table.string("sample_path").length(500).nullable();
            table.timestamp("expires_at").nullable().index();
            table.timestamps();
        })
        .await
}
