const {indexNote,scopeKey,setHeadingAliases}=require("./format");

function sectionEnd(index,h){
  return index.headings.find(n=>n.line>h.line && n.level<=h.level)?.line ?? index.lines.length;
}
function snapshot(text,heading){
  const index=indexNote(text);
  const root=index.headings.find(h=>h.line===heading.line);
  if(!root)throw Error("Heading changed");
  const end=sectionEnd(index,root);
  const nested=index.headings.filter(h=>h.line>=root.line && h.line<end);
  return {index,root,end,nested};
}
function previewTree(text,heading){
  const {index,end,nested}=snapshot(text,heading);
  const stack=[];
  let tree;
  nested.forEach((h,i)=>{
    const aliases=new Set(h.aliasLines);
    const body=index.lines.slice(h.line+1,nested[i+1]?.line??end).filter((_,n)=>!aliases.has(h.line+1+n)).join("\n").trim();
    const node={name:h.name,level:h.level,body,children:[]};
    while(stack.length && stack.at(-1).level>=h.level)stack.pop();
    if(stack.length)stack.at(-1).children.push(node);else tree=node;
    stack.push(node);
  });
  return tree;
}
function removeHeading(text,heading,withContents){
  const {index,root,end,nested}=snapshot(text,heading),lines=index.lines;
  const segment=lines.splice(root.line,end-root.line);
  if(!withContents){
    const aliases=new Set(root.aliasLines.map(n=>n-root.line));
    let shift=0;
    const childLevels=[];
    for(const h of nested.slice(1)){
      while(childLevels.length && childLevels.at(-1)>=h.level)childLevels.pop();
      if(!childLevels.length)shift=h.level-1;
      const n=h.line-root.line;
      segment[n]=segment[n].replace(/^#+/,"#".repeat(h.level-shift));
      childLevels.push(h.level);
    }
    const keep=segment.filter((_,n)=>n>0 && !aliases.has(n));
    const pos=index.headings.find(h=>h.line<root.line || h.line>=end);
    const insert=pos ? (pos.line>=end?pos.line-(end-root.line):pos.line) : lines.length;
    if(keep.some(s=>s.trim()))lines.splice(insert,0,"",...keep,"");
  }
  return lines.join(text.includes("\r\n")?"\r\n":"\n");
}
function editHeading(text,h,path,alias,locale){
  if(!path.length || path.some(p=>!p.trim() || /[\r\n]/.test(p)))throw Error("请输入完整标题路径 / Enter a heading path");
  const join=scopeKey, before=h.path, parent=path.slice(0,-1);
  if(parent.length>=before.length && join(parent.slice(0,before.length))===join(before))
    throw Error("不能移动到自身的子分组 / Cannot move into a descendant");
  const idx=indexNote(text);
  if(idx.headings.some(other=>other.line!==h.line && join(other.path)===join(path)))throw Error("目标已有同名标题 / Heading already exists");
  const updated=setHeadingAliases(text,h,alias.split("、").map(a=>a.trim()).filter(Boolean),locale);
  const {index,root,end,nested}=snapshot(updated,h),lines=index.lines;
  const eol=text.includes("\r\n")?"\r\n":"\n";
  if(join(parent)===join(before.slice(0,-1))){
    lines[root.line]="#".repeat(root.level)+" "+path.at(-1);
    return lines.join(eol);
  }
  const section=lines.splice(root.line,end-root.line);
  const rest=indexNote(lines.join(eol));
  let anchor,level=0,depth=0;
  for(;depth<parent.length;depth++){
    const found=rest.headings.filter(n=>join(n.path)===join(parent.slice(0,depth+1)));
    if(found.length>1)throw Error("目标路径不唯一 / Ambiguous destination");
    if(!found.length)break;
    anchor=found[0];level=anchor.level;
  }
  const prefix=[];
  for(const name of parent.slice(depth))prefix.push("#".repeat(++level)+" "+name,"");
  const delta=level+1-root.level;
  for(const sub of nested){
    if(sub.level+delta>6)throw Error("最多六级标题 / Maximum heading depth is six");
    const i=sub.line-root.line;
    section[i]=sub===root?"#".repeat(sub.level+delta)+" "+path.at(-1):section[i].replace(/^#+/,"#".repeat(sub.level+delta));
  }
  lines.splice(anchor?sectionEnd(rest,anchor):lines.length,0,"",...prefix,...section,"");
  return lines.join(eol);
}
module.exports={previewTree,removeHeading,editHeading};
