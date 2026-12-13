'use strict';
/* 数据层：Neon Postgres（Lakebase Postgres）优先；未配置 DATABASE_URL 时，
   服务仍能启动，自动降级为内存存储，并在日志里明确警告。
   内存存储只在单进程、重启即失，部署时务必配置 Neon。
   驱动：@neondatabase/serverless（HTTP 传输），用池化连接串 DATABASE_URL 做应用流量；
   建表/迁移用直连串 DATABASE_URL_UNPOOLED（见 neon/schema.sql 与 scripts/apply-schema.js）。
   本来长驻型 Node 应用按 Neon 技能首选 node-postgres（pg），但本机沙箱禁了直连
   数据库的 TCP 协议（5432 端口），pg 连不上；HTTP 驱动走 443 端口，在本机和
   Render 上都能用，单人用的拉片应用流量很小，够用。以后若在 Muse 设置里把
   “直接网络协议 → 数据库”从拒绝改成询问，可把本文件换回 pg 连接池，接口不变。
   Neon Auth 与 Realtime 已在项目里开通，但本应用无登录、无实时查询，未接入。 */

const { neon } = require('@neondatabase/serverless');

const databaseUrl = process.env.DATABASE_URL || '';
const configured = Boolean(databaseUrl);

let sql = null;
if (configured) {
  sql = neon(databaseUrl);
} else {
  console.warn('[store] Neon 未配置（缺少 DATABASE_URL），使用内存存储；重启后数据会丢失。请在 Render 环境变量里配置 DATABASE_URL。');
}

const TABLES = { shots: 'shots', knowledge: 'knowledge_items', storyboards: 'storyboards' };

/* 内存降级存储 */
const memory = { shots: [], knowledge_items: [], storyboards: [] };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function rowToRecord(table, row) {
  if (!row) return row;
  if (table === 'shots') {
    return {
      id: row.id, title: row.title, start: row.start, duration: Number(row.duration),
      shotSize: row.shot_size, camera: row.camera, composition: row.composition,
      movement: row.movement, lighting: row.lighting, content: row.content,
      action: row.action, emotion: row.emotion, dialogue: row.dialogue,
      music: row.music, sfx: row.sfx, transition: row.transition,
      montage: row.montage, why: row.why, thumb: row.thumb || '',
      sample: Boolean(row.sample), created_at: row.created_at,
    };
  }
  if (table === 'knowledge_items') {
    return {
      id: row.id, title: row.title, emotion: row.emotion, scene: row.scene,
      rhythm: row.rhythm, tags: row.tags || [], desc: row.description,
      sample: Boolean(row.sample), created_at: row.created_at,
    };
  }
  if (table === 'storyboards') {
    return {
      id: row.id, script: row.script, emotion: row.emotion, scene: row.scene,
      rhythm: row.rhythm, lines: row.lines, shots: row.shots || [],
      created_at: row.created_at,
    };
  }
  return row;
}

function recordToRow(table, rec) {
  if (table === 'shots') {
    return {
      id: rec.id, title: rec.title ?? '', start: rec.start ?? '00:00', duration: rec.duration ?? 0,
      shot_size: rec.shotSize ?? '', camera: rec.camera ?? '', composition: rec.composition ?? '',
      movement: rec.movement ?? '', lighting: rec.lighting ?? '', content: rec.content ?? '',
      action: rec.action ?? '', emotion: rec.emotion ?? '', dialogue: rec.dialogue ?? '',
      music: rec.music ?? '', sfx: rec.sfx ?? '', transition: rec.transition ?? '',
      montage: rec.montage ?? '', why: rec.why ?? '', thumb: rec.thumb || null,
      sample: Boolean(rec.sample),
    };
  }
  if (table === 'knowledge_items') {
    return {
      id: rec.id, title: rec.title ?? '', emotion: rec.emotion ?? '', scene: rec.scene ?? '',
      rhythm: rec.rhythm ?? '', tags: rec.tags || [], description: rec.desc ?? '',
      sample: Boolean(rec.sample),
    };
  }
  if (table === 'storyboards') {
    return {
      id: rec.id, script: rec.script ?? '', emotion: rec.emotion ?? '', scene: rec.scene ?? '',
      rhythm: rec.rhythm ?? '', lines: rec.lines ?? 0, shots: rec.shots || [],
    };
  }
  return rec;
}

async function list(table,id) {
  if (!configured) return [...memory[table]].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).map((r) => rowToRecord(table, r));
  if(table==='shots'||table==='knowledge_items'){
    await prepareImports();
    const records=await sql.query(`SELECT t.*, d.data AS extra,d.archive_id AS work FROM ${table} t
      LEFT JOIN lapian_details d ON d.id=t.id ${id?'WHERE t.id=$1':''} ORDER BY t.created_at DESC, ${table==='shots'?'t.start, ':''}t.id`,id?[id]:[]);
    return records.map(r=>{
      const item=rowToRecord(table,r);
      if(!r.extra)return item;
      item.deep=r.extra;item.work=r.work;
      if(table==='shots'){
        for(const k of ['composition','lighting','action','emotion','transition','montage'])if(!item[k])item[k]=r.extra[k];
        if(!item.thumb)item.thumb=r.extra.frame||'';
        delete item.deep.frame;
      }
      return item;
    });
  }
  const rows = await sql.query(`SELECT * FROM ${table} ORDER BY created_at DESC, ${table==='shots'?'start, ':''}id`);
  return rows.map((r) => rowToRecord(table, r));
}

async function create(table, rec) {
  const row = recordToRow(table, { ...rec, id: rec.id || uid() });
  if (!configured) {
    const stored = { ...row, created_at: new Date().toISOString() };
    memory[table].unshift(stored);
    return rowToRecord(table, stored);
  }
  const keys = Object.keys(row);
  const cols = keys.join(', ');
  const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
  const values = keys.map((k) => (k === 'shots' ? JSON.stringify(row[k]) : row[k]));
  const rows = await sql.query(
    `INSERT INTO ${table} (${cols}) VALUES (${placeholders}) RETURNING *`,
    values,
  );
  return rowToRecord(table, rows[0]);
}

async function update(table, id, rec) {
  const row = recordToRow(table, { ...rec, id });
  delete row.id;
  if(table==='shots' && rec.thumb===undefined)delete row.thumb;
  if (!configured) {
    const i = memory[table].findIndex((r) => r.id === id);
    if (i < 0) return null;
    memory[table][i] = { ...memory[table][i], ...row };
    return rowToRecord(table, memory[table][i]);
  }
  const keys = Object.keys(row);
  const setClause = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
  const values = keys.map((k) => (k === 'shots' ? JSON.stringify(row[k]) : row[k]));
  values.push(id);
  const rows = await sql.query(
    `UPDATE ${table} SET ${setClause} WHERE id = $${values.length} RETURNING *`,
    values,
  );
  return rows.length ? rowToRecord(table, rows[0]) : null;
}

async function remove(table, id) {
  if (!configured) {
    memory[table] = memory[table].filter((r) => r.id !== id);
    return true;
  }
  await sql.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
  return true;
}

async function clearSamples(table) {
  if (!configured) {
    memory[table] = memory[table].filter((r) => !r.sample);
    return true;
  }
  await sql.query(`DELETE FROM ${table} WHERE sample = true`);
  return true;
}

async function seedIfEmpty() {
  // 只在完全没有任何数据时写入示例（5 条拉片 + 5 条知识），并标 sample=true。
  const shots = await list('shots');
  const knowledge = await list('knowledge_items');
  if (shots.length === 0 && knowledge.length === 0) {
    const seed = require('./seed');
    for (const s of seed.shots) await create('shots', s);
    for (const k of seed.knowledge) await create('knowledge_items', k);
    console.log('[store] 已写入示例数据（5 条拉片 + 5 条知识，标“示例”）。');
  }
}

/* ---- 视频导入草稿（服务端持久化，单人用，只存一条 id='current'） ----
   import_drafts 表的 shots jsonb 列存整份草稿对象（含 shots 数组、分段进度
   segmented / segments / segmentDuration、savedAt），title / phase 两列只做
   镜像方便查看；不加列、不动其他三张表。草稿只在用户手动清除或批量存入
   拉片库时删除，刷新、换设备、换浏览器后下次打开都恢复同样的镜头和数量。 */
const DRAFT_ID = 'current';
let memoryDraft = null; /* Neon 未配置时的内存降级：单进程、重启即失（与其它表一致） */

function rowToDraft(row) {
  if (!row) return null;
  const d = row.shots;
  if (d && typeof d === 'object' && Array.isArray(d.shots)) return d;
  return null;
}

async function getDraft() {
  if (!configured) return memoryDraft;
  const rows = await sql.query('SELECT * FROM import_drafts WHERE id = $1', [DRAFT_ID]);
  return rows.length ? rowToDraft(rows[0]) : null;
}

async function saveDraft(draft) {
  if (!draft || !Array.isArray(draft.shots)) throw new Error('草稿格式不正确（缺少镜头列表）');
  if (!configured) { memoryDraft = draft; return draft; }
  await sql.query(
    `INSERT INTO import_drafts (id, title, phase, shots, updated_at) VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, phase = EXCLUDED.phase, shots = EXCLUDED.shots, updated_at = now()`,
    [DRAFT_ID, draft.title || '', draft.phase || '', JSON.stringify(draft)],
  );
  return draft;
}

async function deleteDraft() {
  if (!configured) { memoryDraft = null; return true; }
  await sql.query('DELETE FROM import_drafts WHERE id = $1', [DRAFT_ID]);
  /* 立即 VACUUM：DELETE 只标记死元组，文件大小不变；VACUUM 后数据库已用
     空间马上降下来，用户在导入页看到的用量就是真实用量。单人用的小表，
     失败也不影响删除本身（best-effort）。 */
  try { await sql.query('VACUUM import_drafts'); } catch (e) { console.warn('[store] VACUUM import_drafts 失败（空间稍后由 autovacuum 回收）：', e.message); }
  return true;
}

/* 数据库用量（字节）：供导入页显示“已用 X MB / 免费额度”；Neon 未配置返回 null，
   客户端显示“暂不可用”，不编数字。 */
async function getDbSize() {
  if (!configured) return null;
  const rows = await sql.query('SELECT pg_database_size(current_database()) AS bytes');
  const bytes = Number(rows[0] && rows[0].bytes);
  return Number.isFinite(bytes) ? bytes : null;
}

module.exports = { configured, TABLES, list, create, update, remove, clearSamples, seedIfEmpty, uid, getDraft, saveDraft, deleteDraft, getDbSize };

// One immutable source archive per analysis, independent of subsequent manual edits.
let ready;
function prepareImports() {
  if (!sql) throw Object.assign(new Error('未配置 Neon，未写入'),{status:503});
  if (!ready) ready=sql.query(`CREATE TABLE IF NOT EXISTS lapian_imports (
    id text PRIMARY KEY, title text NOT NULL, state text NOT NULL,
    shots_count integer NOT NULL, cards_count integer NOT NULL,
    payload jsonb NOT NULL, created_at timestamptz DEFAULT now() NOT NULL
  )`).then(()=>sql.query(`CREATE TABLE IF NOT EXISTS lapian_details (
    id text PRIMARY KEY, archive_id text NOT NULL REFERENCES lapian_imports(id), data jsonb NOT NULL
  )`)).catch(e=>{ready=null;throw e});
  return ready;
}
function insertBatch(table,param){
  const columns=Object.keys(recordToRow(table,{})).map(k=>'"'+k+'"').join(',');
  return `INSERT INTO ${table} (${columns})
    SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $${param}::jsonb)
    ORDER BY id ON CONFLICT (id) DO NOTHING RETURNING id`;
}
const importSql=`WITH archive AS (
 INSERT INTO lapian_imports (id,title,state,shots_count,cards_count,payload)
 VALUES ($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT (id) DO NOTHING RETURNING id
), s AS (${insertBatch('shots',7)}),
 k AS (${insertBatch('knowledge_items',8)})
 SELECT (SELECT count(*)::int FROM s) AS shots, (SELECT count(*)::int FROM k) AS cards,
 EXISTS(SELECT 1 FROM archive) AS archived`;
function importParams(p,doc){
  const pack=(table,rows)=>JSON.stringify(rows.map(r=>recordToRow(table,r)));
  return [p.id,p.title,p.status,p.rows.length,p.knowledge.length,
    JSON.stringify(doc),pack('shots',p.rows),pack('knowledge_items',p.knowledge)];
}
async function writeImport(p,doc){
  await prepareImports();
  if(!p.details?.length)return (await sql.query(importSql,importParams(p,doc)))[0];
  // Preserve editable base records. Only the most recent revision supplies annotations.
  const [[result],[counts]]=await sql.transaction([
    sql.query(importSql,importParams(p,doc)),
    sql.query(`WITH changed AS (
      INSERT INTO lapian_details AS old (id,archive_id,data)
      SELECT id,$1,data FROM jsonb_to_recordset($2::jsonb) AS r(id text,data jsonb)
      ORDER BY id ON CONFLICT(id) DO UPDATE SET data=excluded.data,archive_id=excluded.archive_id
      WHERE old.archive_id<>excluded.archive_id AND
       (SELECT created_at FROM lapian_imports WHERE id=old.archive_id)
       < (SELECT created_at FROM lapian_imports WHERE id=excluded.archive_id)
      RETURNING id
    ) SELECT count(*)::int AS enriched FROM changed`,[p.id,JSON.stringify(p.details)])
  ]);
  result.enriched=counts.enriched;
  return result;
}
async function archives(id){
  await prepareImports();
  if(id) return (await sql.query('SELECT payload FROM lapian_imports WHERE id=$1',[id]))[0]?.payload;
  return sql.query('SELECT id,title,state,shots_count,cards_count,created_at FROM lapian_imports ORDER BY created_at DESC LIMIT 50');
}
async function checkImports(){
  await prepareImports();
  // EXPLAIN without ANALYZE checks the real column types and SQL, without writing rows.
  await sql.query('EXPLAIN '+importSql,['probe','probe','probe',0,0,'{}','[]','[]']);
}
Object.assign(module.exports,{writeImport,archives,checkImports});

// The fixed diagnostic runs within one transaction. Its data is never committed.
module.exports.probeImport=async function probeImport(){
  await prepareImports();
  const doc={
    schema:'lapian/1',title:'导入自检 '+require('node:crypto').randomUUID(),source:'测试',
    status:'complete',precision:'毫秒',audio:'无音轨',range:[0,2000],summary:'切点自检',
    shots:['远景','特写'].map((shotSize,i)=>({id:'S'+i,in_ms:i*1000,out_ms:(i+1)*1000,
      content:'钟表',shotSize,why:'强调时间',evidence:'画面'})),
    knowledge:[{title:'远近切换',desc:'用特写突出细节',tags:['剪辑'],sources:['S0','S1']}]
  };
  const p=require('./lapian').plan(doc);
  const args=importParams(p,doc);
  const keys=[p.id,p.rows[0].id,p.rows[1].id,p.knowledge[0].id];
  const [, [first], [again], [read], , [after]]=await sql.transaction([
    sql.query('SAVEPOINT lp_check'),
    sql.query(importSql,args),
    sql.query(importSql,args),
    sql.query(`SELECT
      (SELECT payload=$5::jsonb FROM lapian_imports WHERE id=$1) AS archive,
      (SELECT count(*)::int FROM shots WHERE (id=$2 AND shot_size='远景') OR (id=$3 AND shot_size='特写')) AS shots,
      (SELECT description=$6 AND tags[1]='剪辑' FROM knowledge_items WHERE id=$4) AS card`,
      [...keys,args[5],p.knowledge[0].desc]),
    sql.query('ROLLBACK TO SAVEPOINT lp_check'),
    sql.query(`SELECT NOT EXISTS (SELECT 1 FROM lapian_imports WHERE id=$1)
      AND NOT EXISTS (SELECT 1 FROM shots WHERE id IN ($2,$3))
      AND NOT EXISTS (SELECT 1 FROM knowledge_items WHERE id=$4) AS clean`,keys)
  ]);
  if(!first.archived||first.shots!==2||first.cards!==1||again.archived||again.shots!==0||
    again.cards!==0||!read.archive||read.shots!==2||!read.card||!after.clean)
    throw Object.assign(new Error('写入、去重、回读或回滚核对未通过'),{status:500});
  return {first,again,read,clean:after.clean};
};

module.exports.works=async function(q){
  await prepareImports();
  return sql.query(`WITH latest AS (
    SELECT DISTINCT ON (payload->>'source',payload->>'range') id,title,created_at,shots_count,cards_count,payload
    FROM lapian_imports WHERE payload->>'profile'='deep/1'
    ORDER BY payload->>'source',payload->>'range',created_at DESC
  ) SELECT id,title,created_at,shots_count,cards_count FROM latest
    WHERE strpos(lower(title || ' ' || (payload->>'summary') || ' ' || (payload->>'report')),lower($1))>0
    ORDER BY created_at DESC`,[q]);
};

module.exports.browse=async function(p,query){
  if(!sql){
    const rows=(await list(p.table)).filter(r=>(!p.em||String(r.emotion).split(/[、，,／/|\s]+/).includes(p.em))&&
      (!p.q||JSON.stringify({...r,thumb:null}).toLowerCase().includes(p.q.toLowerCase())));
    return {total:rows.length,items:rows.slice((p.page-1)*p.size,p.page*p.size).map(r=>({id:r.id,title:r.title,start:r.start,duration:r.duration,shot_size:r.shotSize,emotion:r.emotion,preview:(r.content||r.desc||'').slice(0,150),scene:r.scene,created_at:r.created_at,lines:r.lines}))};
  }
  await prepareImports();
  const [items,cats]=await Promise.all([sql.query(query.sql,query.args),
    p.table==='knowledge_items'?sql.query("SELECT DISTINCT d.data->>'category' AS name FROM lapian_details d JOIN knowledge_items k ON k.id=d.id WHERE d.data ? 'category'"):[]]);
  return {items,total:Number(items[0]?.total||0),categories:cats.map(r=>r.name)};
};
module.exports.hasRule=async title=>sql?(await sql.query('SELECT 1 FROM knowledge_items WHERE title=$1 LIMIT 1',[title])).length>0:memory.knowledge_items.some(k=>k.title===title);
module.exports.one=async function(table,id){
  if(!sql)return (await list(table)).find(r=>r.id===id);
  if(table==='storyboards')return rowToRecord(table,(await sql.query('SELECT * FROM storyboards WHERE id=$1',[id]))[0]);
  const item=(await list(table,id))[0];
  if(!item)return;
  if(table==='shots'){
    item.related=await sql.query(`SELECT k.id,k.title FROM knowledge_items k JOIN lapian_details d ON k.id=d.id
      WHERE d.data->'refs' ? $1::text ORDER BY k.title`,[id]);
    const title=(item.emotion||'某情绪')+'时：'+item.shotSize+(item.movement?' + '+item.movement:'')+'（来自 '+item.title+'）';
    item.extracted=!!item.related.length||await module.exports.hasRule(title)||
      (id.startsWith('lp_')&&(await sql.query(`SELECT 1 FROM knowledge_items WHERE starts_with(split_part(description,E'\\n来源 · ',2),$1) AND strpos(description,$2)>0 LIMIT 1`,[item.title+' ','@'+item.start])).length>0);
  }else if(item.deep?.refs){
    item.related=await sql.query('SELECT id,start,left(content,160) AS content FROM shots WHERE id=ANY($1::text[]) ORDER BY start',[item.deep.refs]);
  }
  return item;
};
module.exports.report=async function(id){
  await prepareImports();
  const [doc]=await sql.query(`SELECT title,payload->>'summary' AS summary,payload->>'audio' AS audio,
    payload->>'precision' AS precision,payload->'report' AS report,payload->'scenes' AS scenes,
    shots_count,cards_count FROM lapian_imports WHERE id=$1 AND payload->>'profile'='deep/1'`,[id]);
  if(!doc)return null;
  doc.shots=await sql.query("SELECT s.id,s.start,left(s.content,160) AS content,d.data->>'ref' AS ref FROM shots s JOIN lapian_details d ON s.id=d.id WHERE d.archive_id=$1 ORDER BY s.start",[id]);
  doc.cards=await sql.query('SELECT k.id,k.title FROM knowledge_items k JOIN lapian_details d ON k.id=d.id WHERE d.archive_id=$1 ORDER BY k.title',[id]);
  return doc;
};
module.exports.usage=async function(id){
  await prepareImports();
  const [result]=await sql.query(`WITH chosen AS (SELECT * FROM lapian_imports WHERE id=$1),
    versions AS (SELECT i.* FROM lapian_imports i,chosen c WHERE i.id=c.id OR
       (i.payload->>'source'=c.payload->>'source' AND i.payload->'range'=c.payload->'range' AND i.payload->>'schema'='lapian/1')),
    linked AS (SELECT d.* FROM lapian_details d JOIN versions v ON v.id=d.archive_id)
    SELECT (SELECT count(*) FROM versions) AS versions,
    (SELECT sum(pg_column_size(v)) FROM versions v) AS archives,
    (SELECT sum(pg_column_size(l)) FROM linked l) AS details,
    (SELECT sum(pg_column_size(s)) FROM shots s JOIN linked l ON l.id=s.id) AS shots,
    (SELECT sum(pg_column_size(k)) FROM knowledge_items k JOIN linked l ON l.id=k.id) AS cards`,[id]);
  return result;
};
