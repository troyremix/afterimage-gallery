export const catalogText = {
  works: { title: {label:'作品标题', max:160}, description:{label:'作品描述', max:5000} },
  albums: { title:{label:'相册标题', max:100}, subtitle:{label:'相册副标题', max:100},
    description:{label:'相册介绍', max:3000}, category:{label:'系列分类', max:60}, year:{label:'相册年份', max:20} },
  exhibitions: {title:{label:'展览标题', max:100}, subtitle:{label:'展览副标题', max:100}, description:{label:'展览介绍', max:3000}},
} as const;
export type CatalogKind = keyof typeof catalogText;
export function catalogField(kind: string, field: string): {label:string; max:number} | undefined {
  if (!Object.hasOwn(catalogText, kind)) return;
  const allowed = catalogText[kind as CatalogKind];
  if (Object.hasOwn(allowed, field)) return (allowed as Record<string,{label:string;max:number}>)[field];
}

