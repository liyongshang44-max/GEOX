export type PdfTextPageV1 = { page:number;text:string };
export type PdfReviewFindingV1 = {kind:"SOWING_DEPTH"|"ESTABLISHED_PLANT_DENSITY"|"SOWING_SEED_DENSITY"|"SOWING_TEMPERATURE";unit:string;min:number;max:number;locator:{page:number;text_offset:number;excerpt:string}};
export type PdfTextReviewV1 = {source_sha256:string;declared_source_country:string|null;target_country:string|null;disposition:"OUTSIDE_DECLARED_SOURCE_COUNTRY"|"NEEDS_HUMAN_REVIEW"|"NO_SUPPORTED_TEXT_MATCH_REVIEW_REQUIRED";text_pages_with_content:number;findings:PdfReviewFindingV1[];test_only:true;qualified:false;action_authority:false;production_eligible:false};
export function draftSowingPdfTextReviewV1(input:{pages:PdfTextPageV1[];sourceSha256:string;declaredSourceCountry?:string|null;targetCountry?:string|null}): PdfTextReviewV1;
export function sourceCountryTitleHintV1(pages:PdfTextPageV1[]): {country:string;page:number;label:string}|null;
