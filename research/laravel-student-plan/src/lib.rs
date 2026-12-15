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

    // ECMAScript whitespace, not Rust's broader Unicode whitespace set.
    fn js_space(c:char)->bool{
        matches!(c,'\u{0009}'..='\u{000D}'|'\u{0020}'|'\u{00A0}'|'\u{1680}'|'\u{2000}'..='\u{200A}'|'\u{2028}'|'\u{2029}'|'\u{202F}'|'\u{205F}'|'\u{3000}'|'\u{FEFF}')
    }
    fn id(v:&Value)->bool {v.as_str().is_some_and(|s|!s.trim_matches(js_space).is_empty()&&s.encode_utf16().count()<=256)}
    // Calendar-validated ISO timestamp; preserve text, including offsets.
    fn iso_timestamp(s:&str)->bool{
        let b=s.as_bytes();
        if b.len()<20||b.len()>34||b[4]!=b'-'||b[7]!=b'-'||b[10]!=b'T'||b[13]!=b':'||b[16]!=b':'{return false;}
        let parse=|a:usize,z:usize|->Option<u32>{
            if z>b.len()||!b[a..z].iter().all(u8::is_ascii_digit){return None;}
            std::str::from_utf8(&b[a..z]).ok()?.parse().ok()
        };
        let (Some(y),Some(m),Some(d),Some(h),Some(min),Some(sec))=(parse(0,4),parse(5,7),parse(8,10),parse(11,13),parse(14,16),parse(17,19)) else{return false;};
        let days=match m{1|3|5|7|8|10|12=>31,4|6|9|11=>30,2=>if y%4==0&&(y%100!=0||y%400==0){29}else{28},_=>0};
        if d<1||d>days||h>=24||min>=60||sec>=60{return false;}
        let mut i=19;
        if b.get(i)==Some(&b'.'){
            i+=1;let begin=i;
            while b.get(i).is_some_and(u8::is_ascii_digit){i+=1;}
            if i==begin||i-begin>9{return false;}
        }
        match b.get(i){
            Some(b'Z')=>i+1==b.len(),
            Some(b'+')|Some(b'-')=>i+6==b.len()&&b[i+3]==b':'&&parse(i+1,i+3).is_some_and(|v|v<=23)&&parse(i+4,i+6).is_some_and(|v|v<=59),
            _=>false
        }
    }

    // Safe integers or bounded exact decimals. A candidate is accepted
    // only when its decimal representation round-trips to the same f64.
    fn numeric_text(n:&serde_json::Number)->Option<String>{
        if let Some(i)=n.as_i64(){return (-MAX_SAFE..=MAX_SAFE).contains(&i).then(||i.to_string());}
        let x=n.as_f64()?;
        if !x.is_finite(){return None;}
        if x==0.0{return Some("0".into());}
        if x.fract()==0.0{return (x.abs()<=MAX_SAFE as f64).then(||(x as i64).to_string());}
        if !(0.000001..=100_000_000.0).contains(&x.abs()){return None;}
        let scaled=(x.abs()*1_000_000.0).round() as u64;
        let whole=scaled/1_000_000;
        let fraction=format!("{:06}",scaled%1_000_000);
        let fraction=fraction.trim_end_matches('0');
        if fraction.is_empty(){return None;}
        let out=format!("{}{}.{}",if x<0.0{"-"}else{""},whole,fraction);
        (out.parse::<f64>().ok()?==x).then_some(out)
    }
    fn ids(v:&Value)->bool {v.as_array().is_some_and(|a|a.iter().all(id))}
    fn valid_plan(p:&Value,a:&Value)->bool {
        p.is_object() && id(&p["id"]) && p["userId"]==a["userId"] && p["termId"]==a["termId"]
        && ids(&p["selectedOfferingIds"]) && p["updatedAt"].as_str().is_some_and(iso_timestamp)
        && p.get("coursePriorities").is_none_or(|v|ids(v)||v.as_object().is_some_and(|m|m.values().all(|n|n.as_number().and_then(numeric_text).is_some())))
        && p.get("offeringPriorities").is_none_or(|v|v.as_object().is_some_and(|m|m.values().all(ids)))
        && p.get("wishlistCourseIds").is_none_or(ids)
        && p.get("journeyStep").is_none_or(|v|v.as_i64().is_some_and(|n|(0..=6).contains(&n)))
    }

    // Deliberately bounded exact numeric and ISO timestamp subset.
    // No silent rounding, date conversion or surrogate repair.
    fn canonical(v:&Value)->Option<String> {
        match v {
            Value::Null|Value::Bool(_)|Value::String(_)=>serde_json::to_string(v).ok(),
            Value::Number(n)=>numeric_text(n),
            Value::Array(a)=>Some(format!("[{}]",a.iter().map(canonical).collect::<Option<Vec<_>>>()?.join(","))),
            Value::Object(m)=>{
                let mut keys=m.keys().collect::<Vec<_>>();
                keys.sort_by(|a,b|a.encode_utf16().cmp(b.encode_utf16()));
                let fields=keys.into_iter().map(|k|Some(format!("{}:{}",serde_json::to_string(k).ok()?,canonical(&m[k])?))).collect::<Option<Vec<_>>>()?;
                Some(format!("{{{}}}",fields.join(",")))
            }
        }
    }

    // Exact bytes are necessary to preserve Node's command fingerprints.
    // Unknown fields are included. Unsupported legacy values remain stored
    // but cannot be exposed or overwritten by this narrow Rust candidate.
    fn stored_compatible(raw:&str,user:&str,term:&str,plan_id:&str)->Option<Value>{
        let p:Value=serde_json::from_str(raw).ok()?;
        let a=json!({"userId":user,"termId":term});
        if p["id"]!=plan_id||!valid_plan(&p,&a)||canonical(&p).as_deref()!=Some(raw){return None;}
        Some(p)
    }
    // Private research-only readiness report; never return record IDs or
    // payload fragments. No authorization/public endpoint is implied.
    async fn compatibility_report(conn:&db::Connection)->laravel::Result<Value>{
        conn.transaction(async |tx|{
            let rows=tx.query("SELECT user_id,term_id,plan_id,revision,payload FROM successor_plan").select().await?;
            let mut compatible=0u64;let mut blocked=0u64;let mut exhausted=0u64;
            for row in rows{
                let user:String=row.try_get("user_id")?;let term:String=row.try_get("term_id")?;
                let plan_id:String=row.try_get("plan_id")?;let raw:String=row.try_get("payload")?;
                let rev:i64=row.try_get("revision")?;
                if !id(&json!(user))||!id(&json!(term))||!(1..=MAX_REV).contains(&rev)||stored_compatible(&raw,&user,&term,&plan_id).is_none(){
                    blocked+=1;
                }else if rev==MAX_REV{exhausted+=1;}else{compatible+=1;}
            }
            Ok(json!({"plans":compatible+blocked+exhausted,"compatible":compatible,"blocked":blocked,"revisionExhausted":exhausted,"studentPlanStorageReady":blocked==0&&exhausted==0}))
        }).await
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
            let current=tx.query("SELECT plan_id,revision,payload FROM successor_plan WHERE user_id=? AND term_id=?").bind(user).bind(term).select_one().await?;
            let revision=if let Some(row)=&current{row.try_get::<i64>("revision")?}else{0};
            if revision!=expected{return Ok(status("conflict"));}
            if let Some(row)=&current{
                if row.try_get::<String>("plan_id")?!=plan_id{return Ok(status("invalid"));}
                let raw:String=row.try_get("payload")?;
                if stored_compatible(&raw,user,term,plan_id).is_none(){return Ok(status("invalid"));}
            }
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


    // Trusted synthetic actor boundary. Read and receipt lookup check current
    // account, term and session generation inside the same read transaction.
    async fn lookup(conn:&db::Connection,a:&Value,operation:Option<&str>)->laravel::Result<Value>{
        if !id(&a["userId"])||!id(&a["termId"])||operation.is_some_and(|s|!id(&json!(s))){return Ok(status("invalid"));}
        let Some(generation)=a["sessionVersion"].as_i64().filter(|n|(0..=MAX_REV).contains(n)) else {return Ok(status("invalid"));};
        let user=a["userId"].as_str().expect("checked");
        let term=a["termId"].as_str().expect("checked");
        conn.transaction(async |tx|{
            let auth=tx.query("SELECT 1 FROM successor_actor WHERE user_id=? AND term_id=? AND session_version=? AND active=1").bind(user).bind(term).bind(generation).scalar::<i64>().await?;
            if auth.is_none(){return Ok(status("denied"));}
            if let Some(op)=operation{
                let legacy=tx.query("SELECT 1 FROM successor_legacy_receipt WHERE user_id=? AND term_id=? AND operation_id=?").bind(user).bind(term).bind(op).scalar::<i64>().await?;
                if legacy.is_some(){return Ok(status("unavailable"));}
                let row=tx.query("SELECT revision FROM successor_receipt WHERE user_id=? AND term_id=? AND operation_id=?").bind(user).bind(term).bind(op).select_one().await?;
                return Ok(if let Some(row)=row{json!({"status":"found","value":{"operationId":op,"revision":row.try_get::<i64>("revision")?}})}else{status("missing")});
            }
            let row=tx.query("SELECT plan_id,revision,payload FROM successor_plan WHERE user_id=? AND term_id=?").bind(user).bind(term).select_one().await?;
            let Some(row)=row else{return Ok(status("missing"));};
            let raw:String=row.try_get("payload")?;
            let plan_id:String=row.try_get("plan_id")?;
            let revision:i64=row.try_get("revision")?;
            let Some(plan)=stored_compatible(&raw,user,term,&plan_id) else{return Ok(status("unavailable"));};
            if !(1..=MAX_REV).contains(&revision){return Ok(status("unavailable"));}
            Ok(json!({"status":"found","value":{"revision":revision,"plan":plan}}))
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
        let mut fractional=plan.clone();fractional["unknownHistoricalField"]["value"]=json!(0.123456789);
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

    #[tokio::test]
    async fn imported_legacy_plan_backup_restore_and_scoped_receipts()->laravel::Result<()>{
        let fixture:Value=serde_json::from_str(include_str!("../../../scripts/research/student-plan-recovery-v1.json"))?;
        assert_eq!(fixture["version"],1);
        let source=&fixture["source"];
        let a=&fixture["actor"];
        let old=&source["studentPlanReceipts"][0];
        let op=old["operationId"].as_str().expect("fixture");
        let dir=tempfile::Builder::new().prefix("vahedchi-student-handoff-").tempdir()?;
        let first=app(dir.path(),true);
        first.command("migrate").await.assert_successful();
        let conn=connection(&first).await?;
        seed(&conn).await?;
        conn.close().await;
        drop(first);
        node_phase(dir.path(),"legacy-import");
        let second=app(dir.path(),false);
        let conn=connection(&second).await?;
        assert_eq!(lookup(&conn,a,None).await?,json!({"status":"found","value":{"revision":1,"plan":source["studentPlans"][0]}}));
        assert_eq!(lookup(&conn,a,Some(op)).await?,status("unavailable"));
        let archived=json!({"userId":"fictional-a","termId":"term-b","sessionVersion":0});
        assert_eq!(lookup(&conn,&archived,None).await?,status("denied"));
        assert_eq!(lookup(&conn,&archived,Some(op)).await?,status("denied"));
        let foreign=json!({"userId":"fictional-unknown","termId":"term-a","sessionVersion":0});
        assert_eq!(lookup(&conn,&foreign,None).await?,status("denied"));
        let legacy=json!({"operationId":op,"expectedRevision":1,"plan":fixture["command"]["plan"]});
        assert_eq!(commit(&conn,a,&legacy).await?,status("operation-mismatch"));
        assert_eq!(lookup(&conn,a,Some("after-legacy")).await?,status("missing"));
        assert_eq!(commit(&conn,a,&fixture["command"]).await?,committed("after-legacy",2));
        assert_eq!(lookup(&conn,a,Some("after-legacy")).await?,json!({"status":"found","value":{"operationId":"after-legacy","revision":2}}));
        conn.close().await;
        drop(second);
        node_phase(dir.path(),"legacy-backup");
        // The source is not overwritten; restore into a fresh isolated file.
        let restored=tempfile::Builder::new().prefix("vahedchi-student-handoff-").tempdir()?;
        std::fs::copy(dir.path().join("backup.sqlite"),restored.path().join("student-plan.sqlite"))?;
        // Carry the checkpoint separately from the independently restored DB.
        std::fs::copy(dir.path().join("trusted-checkpoint.json"),restored.path().join("trusted-checkpoint.json"))?;
        node_phase(restored.path(),"legacy-restore-verify");
        // A physically valid earlier backup must not pass the newer checkpoint.
        let stale=tempfile::Builder::new().prefix("vahedchi-student-handoff-").tempdir()?;
        std::fs::copy(dir.path().join("baseline.sqlite"),stale.path().join("student-plan.sqlite"))?;
        std::fs::copy(dir.path().join("trusted-checkpoint.json"),stale.path().join("trusted-checkpoint.json"))?;
        node_phase(stale.path(),"legacy-stale-verify");
        let third=app(restored.path(),false);
        let conn=connection(&third).await?;
        assert_eq!(lookup(&conn,a,None).await?,json!({"status":"found","value":{"revision":2,"plan":fixture["command"]["plan"]}}));
        assert_eq!(lookup(&conn,a,Some(op)).await?,status("unavailable"));
        assert_eq!(commit(&conn,a,&fixture["command"]).await?,committed("after-legacy",2));
        assert_eq!(commit(&conn,a,&legacy).await?,status("operation-mismatch"));
        let row=conn.query("SELECT payload FROM successor_legacy_receipt WHERE user_id='fictional-a' AND term_id='term-a'").select_one().await?.expect("receipt");
        assert_eq!(serde_json::from_str::<Value>(&row.try_get::<String>("payload")?)?,*old);
        assert_eq!(conn.query("SELECT count(*) FROM successor_plan").scalar::<i64>().await?,Some(3));
        assert_eq!(conn.query("SELECT count(*) FROM successor_receipt").scalar::<i64>().await?,Some(1));
        assert_eq!(conn.query("SELECT count(*) FROM successor_audit").scalar::<i64>().await?,Some(1));
        assert_eq!(conn.query("SELECT count(*) FROM successor_import_manifest").scalar::<i64>().await?,Some(1));
        // Revocation and term switch: old scope and receipt inaccessible,
        // archived historical payload retained but only under current scope.
        conn.query("UPDATE successor_actor SET active=0 WHERE user_id='fictional-a'").update().await?;
        assert_eq!(lookup(&conn,a,None).await?,status("denied"));
        assert_eq!(lookup(&conn,a,Some("after-legacy")).await?,status("denied"));
        conn.query("UPDATE successor_actor SET active=1,term_id='term-b',session_version=1 WHERE user_id='fictional-a'").update().await?;
        assert_eq!(lookup(&conn,a,None).await?,status("denied"));
        assert_eq!(lookup(&conn,&archived,None).await?,status("denied"));
        let renewed=json!({"userId":"fictional-a","termId":"term-b","sessionVersion":1});
        assert_eq!(lookup(&conn,&renewed,None).await?,json!({"status":"found","value":{"revision":1,"plan":source["studentPlans"][1]}}));
        let other=json!({"userId":"fictional-b","termId":"term-a","sessionVersion":0});
        assert_eq!(lookup(&conn,&other,None).await?,json!({"status":"found","value":{"revision":1,"plan":source["studentPlans"][2]}}));
        conn.close().await;
        drop(third);
        // Original still has the exact pre-restore state and remains readable.
        node_phase(dir.path(),"legacy-verify");
        Ok(())
    }

    #[test]
    fn exact_date_and_identifier_subset(){
        for value in ["2024-02-29T23:59:59Z","2000-02-29T00:00:00.123Z","2026-12-15T00:00:00Z","2026-01-01T04:30:00+03:30","2026-01-01T00:00:00.123456Z","2026-01-01T00:00:00.1Z","2026-01-01T00:00:00+00:00"]{assert!(iso_timestamp(value),"{value}");}
        for value in ["1900-02-29T00:00:00Z","2026-02-30T00:00:00Z","2026-01-01T24:00:00Z","2026-01-01T00:00:60Z","2026-01-01T00:00:00+24:00","2026-01-01T00:00:00+03:60","2026-01-01T00:00:00.1234567890Z","2026-01-01T00:00:00.a00Z","invalid_timestamp__Z"]{assert!(!iso_timestamp(value),"{value}");}
        assert!(!id(&json!("\u{FEFF}")));assert!(id(&json!("\u{0085}")));
        assert!(id(&json!("😀".repeat(128))));assert!(!id(&json!("😀".repeat(129))));
    }

    #[tokio::test]
    async fn imported_node_payload_preflight_blocks_unsupported_without_data_loss()->laravel::Result<()>{
        let dir=tempfile::Builder::new().prefix("vahedchi-student-handoff-").tempdir()?;
        let first=app(dir.path(),true);
        first.command("migrate").await.assert_successful();
        let conn=connection(&first).await?;
        seed(&conn).await?;
        conn.close().await;drop(first);
        node_phase(dir.path(),"compatibility-import");
        let second=app(dir.path(),false);
        let conn=connection(&second).await?;
        assert_eq!(compatibility_report(&conn).await?,json!({"plans":9,"compatible":7,"blocked":2,"revisionExhausted":0,"studentPlanStorageReady":false}));
        let fixture:Value=serde_json::from_str(include_str!("../../../scripts/research/student-plan-compatibility-v1.json"))?;
        for c in fixture["cases"].as_array().expect("cases"){
            let id=c["planId"].as_str().unwrap();
            let row=conn.query("SELECT user_id,term_id,payload FROM successor_plan WHERE plan_id=?").bind(id).select_one().await?.expect("plan");
            let raw:String=row.try_get("payload")?;
            assert_eq!(stored_compatible(&raw,&row.try_get::<String>("user_id")?,&row.try_get::<String>("term_id")?,id).is_some(),c["ready"].as_bool().unwrap(),"case {}",c["id"]);
        }
        let safe=json!({"userId":"fictional-a","termId":"term-a","sessionVersion":0});
        assert_eq!(lookup(&conn,&safe,None).await?["status"],"found");
        // Temporarily switch a synthetic actor to the incompatible plan;
        // authorization alone cannot permit a lossy read or replacement.
        conn.query("UPDATE successor_actor SET term_id='term-f' WHERE user_id='fictional-a'").update().await?;
        let actor=json!({"userId":"fictional-a","termId":"term-f","sessionVersion":0});
        assert_eq!(lookup(&conn,&actor,None).await?,status("unavailable"));
        let mut replacement=fixture["source"]["studentPlans"][5].clone();
        replacement["unknownHistoricalField"]["n"]=json!(0);
        assert_eq!(commit(&conn,&actor,&json!({"operationId":"must-not-write","expectedRevision":1,"plan":replacement})).await?,status("invalid"));
        conn.query("UPDATE successor_actor SET term_id='term-a' WHERE user_id='fictional-a'").update().await?;
        // Revision exhaustion is separately visible in a private report.
        conn.query("UPDATE successor_plan SET revision=2147483647 WHERE plan_id='compat-safe'").update().await?;
        assert_eq!(compatibility_report(&conn).await?,json!({"plans":9,"compatible":6,"blocked":2,"revisionExhausted":1,"studentPlanStorageReady":false}));
        conn.query("UPDATE successor_plan SET revision=1 WHERE plan_id='compat-safe'").update().await?;
        conn.close().await;drop(second);
        node_phase(dir.path(),"compatibility-verify");
        Ok(())
    }
    #[test]
    fn exact_numeric_subset_against_actual_node(){
        let helper=std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../scripts/research/student-plan-numeric-oracle.mjs");
        let output=std::process::Command::new("node").arg(helper).output().expect("Node numeric oracle");
        assert!(output.status.success());
        let corpus:Value=serde_json::from_slice(&output.stdout).expect("oracle");
        assert_eq!(corpus["version"],1);
        let cases=corpus["cases"].as_array().expect("cases");
        assert_eq!(cases.len(),2207);
        for case in cases{
            let value:Value=serde_json::from_str(case["input"].as_str().unwrap()).expect("numeric input");
            let actual=numeric_text(value.as_number().expect("number"));
            assert_eq!(actual.as_deref(),case["expected"].as_str(),"case {}",case["input"]);
        }
    }
}
