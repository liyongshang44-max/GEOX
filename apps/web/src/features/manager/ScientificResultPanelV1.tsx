import React from 'react';
import type {ScientificResult} from '../../api/managerWorkspaceV1';
// FOUI projection of the original ManagerWorkspaceV1 scientific display. The
// historical mixed Manager workspace is byte-preserved. Require a current lease.
export default function ScientificResultPanelV1({language,scientific,statusLabel}:{language:'zh'|'en';scientific:ScientificResult&{valid_until?:string};statusLabel?:(status:string)=>string}){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en;
 const [expired,setExpired]=React.useState(false);
 React.useEffect(()=>{setExpired(false);if(scientific.display_status!=='AUTHORIZED_RECORDED_RESULT')return;const ms=Date.parse(scientific.valid_until??'')-Date.now();if(!Number.isFinite(ms)||ms<=0){setExpired(true);return;}const timer=setTimeout(()=>setExpired(true),ms);return()=>clearTimeout(timer);},[scientific]);
 if(scientific.display_status==='AUTHORIZED_RECORDED_RESULT'&&(expired||!Number.isFinite(Date.parse(scientific.valid_until??''))||Date.parse(scientific.valid_until??'')<=Date.now()))return <p>{tr('科学评价展示许可已失效，请重新读取。','Scientific display permission expired; read again.')}</p>;
 const scientificLabel=(s:string)=>{
 const l:Record<string,[string,string]>={DIRECTLY_APPLICABLE:['直接适用','Directly applicable'],APPLICABLE_WITH_GOVERNED_TRANSFORM:['需要已治理转换','Governed transformation required'],CALIBRATION_REQUIRED:['需要校准','Calibration required'],BOUNDED_EXTRAPOLATION:['有界外推','Bounded extrapolation'],UNRESOLVED:['适用性未确定','Applicability unresolved'],CONFLICT:['存在条件冲突','Conflicting conditions'],NOT_RELEVANT:['不相关','Not relevant'],QUALIFIED:['科学用途已具资格','Scientific use qualified'],UNQUALIFIED:['科学用途未具资格','Scientific use unqualified'],PROHIBITED:['禁止科学使用','Scientific use prohibited'],REVOKED:['资格已撤销','Qualification revoked'],MATERIAL:['与问题相关','Material to question'],ALLOWED:['允许原生运行用途','Native runtime use allowed'],CONDITIONAL:['有条件使用','Conditional use'],BLOCKED:['使用受阻','Use blocked'],MATCH:['匹配','Match'],MISMATCH:['不匹配','Mismatch'],UNKNOWN:['未知','Unknown'],AMBIGUOUS:['有歧义','Ambiguous'],TRANSFORMABLE:['可转换','Transformable'],INVALID:['无效','Invalid']};
 const pair=l[s];return pair?tr(pair[0],pair[1]):tr('待核对','Requires verification');
 };

 return <section aria-label={tr('科学评价','Scientific assessment')}>
     <p>{tr('以下为历史评价记录，不是当前资格证明、作物排名或种植建议。','Recorded assessment only; not current qualification, a crop ranking or planting advice.')}</p>
     {scientific.display_status==='DISPLAY_PERMISSION_NOT_ESTABLISHED'?<p>{tr('评价内容尚未获展示授权。','Assessment content display is not authorized.')}</p>:scientific.display_status==='NO_COMPLETED_ASSESSMENTS'?<p>{statusLabel?statusLabel(scientific.status):tr('暂无已完成评价','No completed assessment')}</p>:scientific.display_status==='AUTHORIZED_RECORDED_RESULT'?scientific.assessments.map(a=><article key={a.assessment_ref.semantic_hash}>
      {a.crop_code&&<h4>{a.crop_code==='CORN'?tr('玉米','Maize'):tr('大豆','Soybean')}</h4>}{a.knowledge_ref&&<p>{tr('知识引用','Knowledge reference')}: {a.knowledge_ref.logical_id} · {a.knowledge_ref.version}</p>}<h4>{tr('科学适用性','Scientific applicability')}: {scientificLabel(a.transport_status)}</h4>
      <p>{tr('科学使用状态','Scientific use')}: {scientificLabel(a.scientific_use_status)} · {tr('运行用途','Runtime use')}: {scientificLabel(a.runtime_use)} · {a.decision_relevance?tr('问题相关性','Relevance')+': '+scientificLabel(a.decision_relevance):tr('其他科学条件未授权展示','Other scientific conditions withheld')}</p>
      {a.conditions&&<><h5>{tr('条件匹配','Condition matching')}</h5><ul>{a.conditions.map((c,i)=><li key={c.semantic_id+':'+i}>{c.semantic_id}: {scientificLabel(c.status)}{c.status==='MISMATCH'&&(c.semantic_id==='crop.code'?<> · {tr('跨作物知识不匹配（不代表田块种植条件不合格）','Cross-crop knowledge mismatch (not a finding of unsuitable field conditions)')}</>:<> · {tr('科学条件不匹配（见原生条件标识）','Scientific condition mismatch (see native condition identifier)')}</>)}</li>)}</ul></>}
      {a.scientific_use_status==='PROHIBITED'&&<p>{tr('科学用途禁止（原生科学使用状态）','Scientific use prohibited (native scientific use status)')}</p>}
      {a.missing_context_semantic_ids&&<><h5>{tr('缺失上下文','Missing context')}</h5>{a.missing_context_semantic_ids.length?<ul>{a.missing_context_semantic_ids.map(s=><li key={s}>{s}</li>)}</ul>:<p>{tr('此记录未列出缺失语义；不代表全部农业证据已齐备。','No missing semantics listed in this record; not proof that all agronomic evidence is complete.')}</p>}</>}
      <h5>{tr('当地校准要求（原生代码）','Local calibration requirements (native codes)')}</h5>{a.required_calibration_codes.length?<ul>{a.required_calibration_codes.map(c=><li key={c}>{c}</li>)}</ul>:<p>{tr('此记录未列出校准代码。','No calibration codes listed in this record.')}</p>}
      <details><summary>{tr('未支持条件与证据引用','Unsupported constraints and evidence refs')}</summary><p>{a.unsupported_constraint_codes?.join(', ')}</p><code>{a.assessment_ref.logical_id} · {a.assessment_ref.semantic_hash}</code></details>
     </article>):<p>{tr('结果状态待核对。','Result status requires verification.')}</p>}
    </section>;
}
