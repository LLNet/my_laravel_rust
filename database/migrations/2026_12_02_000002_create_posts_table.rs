use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("posts", |table| {
            table.id();
            table.string("title");
            table.string("slug").unique();
            table.text("excerpt").nullable();
            table.jsonb("blocks").default("[]");
            table.timestamp("published_at").nullable().index();
            table.timestamps();
        })
        .await
}
