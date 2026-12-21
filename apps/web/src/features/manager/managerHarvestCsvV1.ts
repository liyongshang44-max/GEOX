// A bounded transcription helper. Never selects a field/season or sends a write.
export const harvestCsvHeaderV1="田块名称,作物季开始日期,作物季结束日期,实际收获商品,实际收获日期,实际收获面积(ha),实际收获重量,重量单位,收获含水率(%),资料日期";
export function harvestCsvDraftV1(input:string,expected:{name:string;start:string|null;end:string|null;today:string}):Record<string,string>{
 const lines=input.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n").replace(/\n$/,"").split("\n");
 if(lines.length!==2||lines[0]!==harvestCsvHeaderV1)throw Error("请使用模板，每次只导入一条已结束作物季的收获记录。");
 // These rows contain one record and no multiline cells. Double quotes can escape commas or quotes.
 const tokens=/("(?:[^"]|"")*"|[^",]*)(,|$)/gy,values:string[]=[];
 const line=lines[1];
 let i=0;
 while(i<=line.length){
  tokens.lastIndex=i;
  const m=tokens.exec(line);
  if(!m||m.index!==i)throw Error("CSV 引号或分隔符不正确。");
  const cell=m[1].startsWith('"')?m[1].slice(1,-1).replace(/""/g,'"'):m[1];
  if(/[\x00-\x1f\x7f]/.test(cell))throw Error("CSV 单元格不能包含控制字符。");
  values.push(cell.trim());
  if(!m[2])break;
  i=tokens.lastIndex;
 }
 if(values.length!==10)throw Error("CSV 列数不符。");
 const [name,start,end,product,harvest,area,mass,unit,moisture,source]=values;
 if(!expected.start||!expected.end||name!==expected.name.trim()||start!==expected.start||end!==expected.end)throw Error("表中的田块或作物季与当前选择不一致，未导入。");
 const date=(x:string)=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const number=(x:string,max:number)=>/^\d+(?:\.\d+)?$/.test(x)&&Number(x)<=max;
 if(!product||product.length>500||!date(harvest)||harvest<start||harvest>end||!date(source)||source<harvest||source>expected.today)throw Error("请核对收获商品、实际收获日期及资料日期。");
 if(!number(area,1e12)||Number(area)<=0||!number(mass,1e12)||!["kg","t"].includes(unit)||moisture!==""&&(!number(moisture,100)||Number(moisture)>=100))throw Error("请核对收获面积、重量、kg/t 单位与含水率。");
 return {product_label:product,harvest_date:harvest,harvested_area_ha:area,harvested_mass:mass,mass_unit:unit,moisture_pct:moisture,source_date:source};
}
