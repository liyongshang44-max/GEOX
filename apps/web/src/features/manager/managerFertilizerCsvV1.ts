// Transcribe one existing stock-system export; not a new stock declaration or an inventory write.
import {cellsV1} from './managerHarvestCsvV1';
const keys=['source_ref','version','as_of','valid_until','lot_ref','product_label','label_version','basis','unit','quantity','reserved','consumed','unavailable'] as const;
export const fertilizerCsvHeaderV1='来源,版本,盘点日,有效截止日,批次,商品,标签版本,数量口径,单位,在库量,未释放预留,已消耗,其他不可用';
export function fertilizerCsvDraftV1(text:string){
 const lines=text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
 if(lines.length!==2||![fertilizerCsvHeaderV1,keys.join(',')].includes(lines[0]))throw Error('请选择一条完整的同批次库存系统导出记录。');
 const [source_ref,version,as_of,valid_until,lot_ref,product_label,label_version,basis,unit,...numbers]=cellsV1(lines[1],keys.length);
 const isDay=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 if(![source_ref,lot_ref,product_label,label_version].every(s=>s.length>0&&s.length<=300)||!(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(version))||!isDay(as_of)||!isDay(valid_until)||as_of>valid_until||basis!=='ON_HAND'||unit!=='kg'||!numbers.every(s=>/^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)<=1e9))throw Error('请核对肥料来源、批次、版本、日期以及在库千克口径。');
 const [quantity,reserved,consumed,unavailable]=numbers.map(Number);
 if(quantity-reserved-unavailable<0)throw Error('预留和其他不可用数量不能超过在库量。');
 return {source_ref,version,as_of,valid_until,lot_ref,product_label,label_version,basis,unit,quantity,reserved,consumed,unavailable};
}
