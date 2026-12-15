#![forbid(unsafe_code)]
// Test-only Laravel Rust student-plan qualification. No executable, HTTP
// routes, production auth, database credentials or configurable file path.
#[cfg(test)]
mod tests {
    use laravel::{Application, db};
    use laravel::config::{Env, database::ConnectionConfig};
    use laravel::testing::MakesConsoleRequests;
    use laravel::crypt::{Cipher,Encrypter};
    use serde_json::{json, Value};
    use sha2::{Digest,Sha256};
    db::migrations!(fn plan_migrations = "migrations");
    const MAX_REV: i64 = 2_147_483_647;
    const MAX_SAFE: i64 = 9_007_199_254_740_991;

    fn app(path: &std::path::Path, create: bool) -> Application {
        let base=path.to_owned();
        Application::configure()
            .replace_env(Env::from_iter([("APP_ENV","testing")]))
            .with_config(move |config,_| {
                config.app.base_path=base.clone();
                config.app.key=Some(Encrypter::generate_key(Cipher::Aes256Cbc));
                config.database.default="primary".into();
                let mut connection=ConnectionConfig::new(if create {
                    "sqlite://student-plan.sqlite?mode=rwc&journal_mode=wal&synchronous=full&busy_timeout=5000"
                } else {
                    "sqlite://student-plan.sqlite?mode=rw&journal_mode=wal&synchronous=full&busy_timeout=5000"
                }).initialize("PRAGMA foreign_keys=ON");
                connection.max_connections=1;
                config.database.connections.insert("primary".into(),connection);
            })
            .with_migrations(plan_migrations()).create()
    }

    fn id(v:&Value)->bool {v.as_str().is_some_and(|s|!s.trim().is_empty()&&s.encode_utf16().count()<=256)}
    fn ids(v:&Value)->bool {v.as_array().is_some_and(|a|a.iter().all(id))}
    fn valid_plan(p:&Value,a:&Value)->bool {
        p.is_object() && id(&p["id"]) && p["userId"]==a["userId"] && p["termId"]==a["termId"]
        && ids(&p["selectedOfferingIds"]) && p["updatedAt"].as_str().is_some_and(|s|s.ends_with('Z')&&s.len()>=20)
        && p.get("coursePriorities").is_none_or(|v|ids(v)||v.as_object().is_some_and(|m|m.values().all(|n|n.as_i64().is_some_and(|n|(-MAX_SAFE..=MAX_SAFE).contains(&n)))))
        && p.get("offeringPriorities").is_none_or(|v|v.as_object().is_some_and(|m|m.values().all(ids)))
        && p.get("wishlistCourseIds").is_none_or(ids)
        && p.get("journeyStep").is_none_or(|v|v.as_i64().is_some_and(|n|(0..=6).contains(&n)))
    }

    // Deliberately qualified subset: integer-valued JSON only. JS float and
    // date normalization, exotic Unicode identifiers and full validation
    // need separate parity evidence before a production wire contract.
    fn canonical(v:&Value)->Option<String> {
        match v {
            Value::Null|Value::Bool(_)|Value::String(_)=>serde_json::to_string(v).ok(),
            Value::Number(n)=>n.as_i64().filter(|n|(-MAX_SAFE..=MAX_SAFE).contains(n)).map(|n|n.to_string()),
            Value::Array(a)=>Some(format!("[{}]",a.iter().map(canonical).collect::<Option<Vec<_>>>()?.join(","))),
            Value::Object(m)=>{
                let mut keys=m.keys().collect::<Vec<_>>();
                keys.sort_by(|a,b|a.encode_utf16().cmp(b.encode_utf16()));
                let fields=keys.into_iter().map(|k|Some(format!("{}:{}",serde_json::to_string(k).ok()?,canonical(&m[k])?))).collect::<Option<Vec<_>>>()?;
                Some(format!("{{{}}}",fields.join(",")))
            }
        }
    }
    fn status(s:&str)->Value{json!({"status":s})}
    fn committed(op:&str,rev:i64)->Value{json!({"status":"committed","receipt":{"operationId":op,"revision":rev}})}

    // Actor is a trusted synthetic server-side fixture; this is not an
    // authentication endpoint and must never be mounted as one.
    async fn commit(conn:&db::Connection,a:&Value,c:&Value)->laravel::Result<Value>{
        if !id(&a["userId"])||!id(&a["termId"])||!id(&c["operationId"])||!valid_plan(&c["plan"],a){return Ok(status("invalid"));}
        let Some(generation)=a["sessionVersion"].as_i64().filter(|n|(0..=MAX_REV).contains(n)) else {return Ok(status("invalid"));};
        let Some(expected)=c["expectedRevision"].as_i64().filter(|n|(0..MAX_REV).contains(n)) else {return Ok(status("invalid"));};
        let Some(encoded)=canonical(&c["plan"]) else{return Ok(status("invalid"));};
        let Some(canonical_command)=canonical(&json!([expected,c["plan"]])) else{return Ok(status("invalid"));};
        let fingerprint=hex::encode(Sha256::digest(canonical_command.as_bytes()));
        let user=a["userId"].as_str().expect("checked");
        let term=a["termId"].as_str().expect("checked");
        let op=c["operationId"].as_str().expect("checked");
        let plan_id=c["plan"]["id"].as_str().expect("checked");
        conn.transaction(async |tx|{
            // First statement obtains the SQLite writer lock. Authorization
            // and plan validation then observe the same transaction snapshot.
            tx.query("UPDATE successor_actor SET active=active WHERE user_id=?").bind(user).update().await?;
            let auth=tx.query("SELECT 1 FROM successor_actor WHERE user_id=? AND term_id=? AND session_version=? AND active=1").bind(user).bind(term).bind(generation).scalar::<i64>().await?;
            if auth.is_none(){return Ok(status("denied"));}
            let legacy=tx.query("SELECT 1 FROM successor_legacy_receipt WHERE user_id=? AND term_id=? AND operation_id=?").bind(user).bind(term).bind(op).scalar::<i64>().await?;
            if legacy.is_some(){return Ok(status("operation-mismatch"));}
            let prior=tx.query("SELECT revision,request_hash FROM successor_receipt WHERE user_id=? AND term_id=? AND operation_id=?").bind(user).bind(term).bind(op).select_one().await?;
            if let Some(row)=prior {
                let old:String=row.try_get("request_hash")?;
                return Ok(if old==fingerprint{committed(op,row.try_get("revision")?)}else{status("operation-mismatch")});
            }
            let current=tx.query("SELECT plan_id,revision FROM successor_plan WHERE user_id=? AND term_id=?").bind(user).bind(term).select_one().await?;
            let revision=if let Some(row)=&current{row.try_get::<i64>("revision")?}else{0};
            if revision!=expected{return Ok(status("conflict"));}
            if let Some(row)=&current{if row.try_get::<String>("plan_id")?!=plan_id{return Ok(status("invalid"));}}
            for group in c["plan"]["selectedOfferingIds"].as_array().expect("checked"){
                let allowed=tx.query("SELECT 1 FROM successor_allowed_group WHERE user_id=? AND term_id=? AND group_id=?").bind(user).bind(term).bind(group.as_str().expect("checked")).scalar::<i64>().await?;
                if allowed.is_none(){return Ok(status("denied"));}
            }
            let next=revision+1;
            if current.is_some(){
                let n=tx.query("UPDATE successor_plan SET revision=?,payload=? WHERE user_id=? AND term_id=? AND revision=?").bind(next).bind(&encoded).bind(user).bind(term).bind(revision).update().await?;
                laravel::abort_unless(n==1,409)?;
            }else{
                tx.query("INSERT INTO successor_plan VALUES(?,?,?,?,?)").bind(user).bind(term).bind(plan_id).bind(next).bind(&encoded).insert().await?;
            }
            tx.query("INSERT INTO successor_receipt VALUES(?,?,?,?,?)").bind(user).bind(term).bind(op).bind(next).bind(&fingerprint).insert().await?;
            tx.query("INSERT INTO successor_audit VALUES(?,?,?,?)").bind(user).bind(term).bind(op).bind(next).insert().await?;
            Ok(committed(op,next))
        }).await
    }

    async fn connection(app:&Application)->laravel::Result<db::Connection>{
        app.resolve::<db::DatabaseManager>().await.default_connection()
    }
    async fn seed(conn:&db::Connection)->laravel::Result<()>{
        for sql in [
            "INSERT INTO successor_actor VALUES('fictional-a','term-a',0,1),('fictional-b','term-a',0,1)",
            "INSERT INTO successor_allowed_group VALUES('fictional-a','term-a','g1'),('fictional-a','term-a','g2'),('fictional-a','term-b','g1'),('fictional-b','term-a','g1')"
        ]{conn.query(sql).statement().await?;}
        Ok(())
    }
    async fn verify_final(conn:&db::Connection,fixture:&Value)->laravel::Result<()>{
        for final_row in fixture["final"].as_array().expect("final"){
            let a=&final_row["actor"];
            let row=conn.query("SELECT revision,payload FROM successor_plan WHERE user_id=? AND term_id=?").bind(a["userId"].as_str().unwrap()).bind(a["termId"].as_str().unwrap()).select_one().await?.expect("plan");
            assert_eq!(row.try_get::<i64>("revision")?,final_row["revision"].as_i64().unwrap());
            let payload:Value=serde_json::from_str(&row.try_get::<String>("payload")?)?;
            assert_eq!(payload,final_row["plan"]);
        }
        for sql in ["SELECT count(*) FROM successor_receipt","SELECT count(*) FROM successor_audit"]{
            assert_eq!(conn.query(sql).scalar::<i64>().await?,Some(4));
        }
        Ok(())
    }
    #[tokio::test]
    async fn shared_node_corpus_actual_laravel_sqlite_reopen_and_rollback()->laravel::Result<()>{
        let fixture:Value=serde_json::from_str(include_str!("../../../scripts/research/student-plan-parity-v1.json"))?;
        assert_eq!(fixture["version"],1);
        let dir=tempfile::tempdir()?;
        let first=app(dir.path(),true);
        first.command("migrate").await.assert_successful();
        first.command("migrate").await.assert_successful();
        let conn=connection(&first).await?;
        seed(&conn).await?;
        for c in fixture["cases"].as_array().expect("cases"){
            assert_eq!(commit(&conn,&c["actor"],&c["command"]).await?,c["expected"],"case {}",c["id"]);
        }
        verify_final(&conn,&fixture).await?;
        let a=&fixture["final"][0]["actor"];
        let plan=&fixture["final"][0]["plan"];
        conn.query("CREATE TRIGGER reject_audit BEFORE INSERT ON successor_audit WHEN NEW.operation_id='injected' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END").statement().await?;
        assert!(commit(&conn,a,&json!({"operationId":"injected","expectedRevision":3,"plan":plan})).await.is_err());
        verify_final(&conn,&fixture).await?;
        let mut fractional=plan.clone();fractional["unknownHistoricalField"]["value"]=json!(0.5);
        assert_eq!(commit(&conn,a,&json!({"operationId":"fraction","expectedRevision":3,"plan":fractional})).await?,status("invalid"));
        conn.close().await;
        let reopened=app(dir.path(),false);
        let conn=connection(&reopened).await?;
        verify_final(&conn,&fixture).await?;
        assert_eq!(commit(&conn,&fixture["cases"][0]["actor"],&fixture["cases"][0]["command"]).await?,fixture["cases"][0]["expected"]);
        conn.query("UPDATE successor_actor SET session_version=1 WHERE user_id='fictional-a'").update().await?;
        assert_eq!(commit(&conn,a,&json!({"operationId":"new","expectedRevision":3,"plan":plan})).await?,status("denied"));
        verify_final(&conn,&fixture).await?;
        conn.close().await;
        Ok(())
    }

    // Exercise the same physical file in both directions. The helper is
    // called only with this test-owned temporary directory and fixed fixture.
    fn node_phase(path:&std::path::Path,phase:&str){
        let helper=std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../scripts/research/sqlite-student-plan-handoff.mjs");
        let status=std::process::Command::new("node")
            .arg("--experimental-strip-types").arg(helper).arg(path).arg(phase)
            .status().expect("isolated Node runtime");
        assert!(status.success(),"synthetic Node handoff failed");
    }

    #[tokio::test]
    async fn sequential_node_rust_node_rust_same_file_and_receipts()->laravel::Result<()>{
        let fixture:Value=serde_json::from_str(include_str!("../../../scripts/research/student-plan-parity-v1.json"))?;
        let dir=tempfile::Builder::new().prefix("vahedchi-student-handoff-").tempdir()?;
        let first=app(dir.path(),true);
        first.command("migrate").await.assert_successful();
        let conn=connection(&first).await?;
        seed(&conn).await?;
        conn.close().await;
        drop(first);
        // Node commits the first operation on the Laravel-created schema.
        node_phase(dir.path(),"prefix");
        let second=app(dir.path(),false);
        let conn=connection(&second).await?;
        for c in fixture["cases"].as_array().expect("cases"){
            assert_eq!(commit(&conn,&c["actor"],&c["command"]).await?,c["expected"],"case {}",c["id"]);
        }
        verify_final(&conn,&fixture).await?;
        conn.close().await;
        drop(second);
        // Node verifies Rust receipts against its own canonical hashing,
        // retries every shared case and commits one additional operation.
        node_phase(dir.path(),"finish");
        let third=app(dir.path(),false);
        let conn=connection(&third).await?;
        let actor=&fixture["final"][0]["actor"];
        let mut plan=fixture["final"][0]["plan"].clone();
        plan["wishlistCourseIds"]=json!(["handoff-course"]);
        let command=json!({"operationId":"handoff-node","expectedRevision":3,"plan":plan});
        assert_eq!(commit(&conn,actor,&command).await?,committed("handoff-node",4));
        let row=conn.query("SELECT revision,payload FROM successor_plan WHERE user_id='fictional-a' AND term_id='term-a'").select_one().await?.expect("plan");
        assert_eq!(row.try_get::<i64>("revision")?,4);
        assert_eq!(serde_json::from_str::<Value>(&row.try_get::<String>("payload")?)?,plan);
        assert_eq!(conn.query("SELECT count(*) FROM successor_receipt").scalar::<i64>().await?,Some(5));
        assert_eq!(conn.query("SELECT count(*) FROM successor_audit").scalar::<i64>().await?,Some(5));
        assert_eq!(conn.query("SELECT count(*) FROM successor_plan").scalar::<i64>().await?,Some(2));
        conn.close().await;
        Ok(())
    }
}
