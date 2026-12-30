// Bounded transcription of an existing seed-stock export, not a stock write or authorization.
import {cellsV1} from './managerHarvestCsvV1';
const keys=['source_ref','version','as_of','valid_until','lot_ref','crop_code','variety_name','label_version','basis','unit','seeds_per_bag','quantity','reserved','consumed','unavailable'] as const;
export const seedCsvHeaderV1='来源,版本,盘点日,有效截止日,批次,作物,品种,标签版本,数量口径,单位,每袋粒数,数量,未释放预留,已消耗,其他不可用';
export function seedCsvDraftV1(text:string){
 const lines=text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
 if(lines.length!==2||![seedCsvHeaderV1,keys.join(',')].includes(lines[0]))throw Error('请选择一条完整的同批次库存系统导出记录。');
 const [source_ref,version,as_of,valid_until,lot_ref,crop_code,variety_name,label_version,basis,unit,perBag,...numbers]=cellsV1(lines[1],keys.length);
 const isDay=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const isId=(s:string)=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s);
 const integer=(s:string)=>/^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)<=1e9;
 if(![source_ref,lot_ref,variety_name,label_version].every(s=>s.length>0&&s.length<=300)||!isId(version)||!isId(crop_code)||!isDay(as_of)||!isDay(valid_until)||as_of>valid_until||!['OPENING','ON_HAND'].includes(basis)||!['seed','bag'].includes(unit)||!numbers.every(integer))throw Error('请核对种子来源、批次、日期和盘点口径。');
 const seeds_per_bag=unit==='seed'&&perBag===''?null:unit==='bag'&&integer(perBag)&&Number(perBag)>0?Number(perBag):undefined;
 if(seeds_per_bag===undefined)throw Error('按袋须提供真实每袋粒数，按粒则留空。');
 const [quantity,reserved,consumed,unavailable]=numbers.map(Number),factor=seeds_per_bag??1;
 if(quantity-(basis==='OPENING'?consumed:0)-reserved-unavailable<0||![quantity,reserved,consumed,unavailable].every(n=>Number.isSafeInteger(n*factor)))throw Error('库存数量及预留不一致，或粒数超出安全范围。');
 return {source_ref,version,as_of,valid_until,lot_ref,crop_code,variety_name,label_version,basis,unit,seeds_per_bag,quantity,reserved,consumed,unavailable};
}
