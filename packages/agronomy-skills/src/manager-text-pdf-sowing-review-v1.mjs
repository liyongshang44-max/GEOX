// A discovery draft only. No mapping to QualifiedKnowledge, a Basis or a measure.
const countryCode=/^[A-Z]{2}$/;
const tokens=[
 {kind:"SOWING_SEED_DENSITY",unit:"seeds/ha",pattern:/\bSown seeds per hectare:\s*(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\s*(?:to|[-–])\s*(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\b/gi},
 {kind:"ESTABLISHED_PLANT_DENSITY",unit:"plants/ha",pattern:/\bEstablished plants per hectare:\s*(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\s*(?:to|[-–])\s*(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\b/gi},
 {kind:"SOWING_SEED_DENSITY",unit:"seeds/ha",pattern:/\b(?:sowing rate|seed rate|seeding rate)\b[^.!?]{0,80}?(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\s*(?:to|[-–])\s*(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\s*seeds\s*\/\s*ha\b/gi},
 {kind:"SOWING_TEMPERATURE",unit:"°C",pattern:/\b(?:sowing temperature|planting temperature|soil temperature)\s*(?:of\s+|is\s+)?(\d{1,2}(?:\.\d{1,2})?)\s*(?:to|[-–])\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:°\s*C|degrees?\s+Celsius)\b/gi},

 {kind:"SOWING_DEPTH",unit:"cm",pattern:/\b(?:sowing depth|planting depth|depth of)\s*:?[ ]*(?:of\s+|is\s+)?(\d{1,2}(?:\.\d{1,2})?)\s*(?:to|[-–])\s*(\d{1,2}(?:\.\d{1,2})?)\s*cm\b/gi},
 {kind:"ESTABLISHED_PLANT_DENSITY",unit:"plants/ha",pattern:/\b(?:plant population|plant density)\b[^.!?]{0,100}?(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\s*(?:to|[-–])\s*(\d{2,3}(?:[ ,]\d{3})|\d{4,6})\s*plants\s*\/\s*ha\b/gi},
];
export function draftSowingPdfTextReviewV1({pages,sourceSha256,declaredSourceCountry=null,targetCountry=null}){
 if(!/^[a-f0-9]{64}$/.test(sourceSha256??"")||!Array.isArray(pages)||!pages.length||pages.length>80||
    ![declaredSourceCountry,targetCountry].every(v=>v===null||countryCode.test(v)))throw Error("PDF_REVIEW_INPUT_INVALID");
 const found=[]; let previousPage=0,totalText=0;
 for(const row of pages){
  if(!Number.isSafeInteger(row?.page)||row.page<=previousPage||row.page>200||typeof row.text!=="string"||row.text.length>32000)throw Error("PDF_PAGE_INPUT_INVALID");
  previousPage=row.page;totalText+=row.text.length;
  if(totalText>500000)throw Error("PDF_TEXT_LIMIT");
  // Stable locator is physical PDF page + offset/excerpt in whitespace-normalized page text.
  const text=row.text.replace(/\s+/g," ").trim();
  for(const token of tokens)for(const match of text.matchAll(token.pattern)){
   const min=Number(match[1].replace(/[ ,]/g,"")),max=Number(match[2].replace(/[ ,]/g,""));
   if(min<=0||max<min)continue;
   if(found.length>=80)throw Error("PDF_REVIEW_MATCH_LIMIT");
   found.push({kind:token.kind,unit:token.unit,min,max,locator:{page:row.page,text_offset:match.index,excerpt:match[0]}});
  }
 }
 const mismatch=declaredSourceCountry!==null&&targetCountry!==null&&declaredSourceCountry!==targetCountry;
 return {source_sha256:sourceSha256,declared_source_country:declaredSourceCountry,target_country:targetCountry,
  disposition:mismatch?"OUTSIDE_DECLARED_SOURCE_COUNTRY":found.length?"NEEDS_HUMAN_REVIEW":"NO_SUPPORTED_TEXT_MATCH_REVIEW_REQUIRED",
  text_pages_with_content:pages.filter(p=>p.text.trim()).length,findings:found,test_only:true,qualified:false,action_authority:false,production_eligible:false};
}

// Narrow source-country clue from the opening physical page title. A clue
// does not establish the document's full geographical applicability.
export function sourceCountryTitleHintV1(pages){
 const cover=pages.find(p=>p.page===1)?.text?.replace(/\s+/g," ").trim().slice(0,700)??"";
 if(!cover||typeof Intl.DisplayNames!=="function")return null;
 const en=new Intl.DisplayNames(["en"],{type:"region",fallback:"none"});
 const zh=new Intl.DisplayNames(["zh-CN"],{type:"region",fallback:"none"});
 const found=[];
 for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){
  const code=String.fromCharCode(a,b),name=en.of(code);
  if(!name||name===code||name.length<4)continue;
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const title=new RegExp("\\b(?:production|cultivation|growing|farming)\\s+in\\s+"+escaped+"(?=[\\s.,;:]|$)","i");
  if(title.test(cover))found.push({country:code,page:1,label:zh.of(code)??name});
 }
 return found.length===1?found[0]:null;
}
