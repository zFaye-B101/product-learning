const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function bilingualArticles(documents,stableId){
  return documents.map(doc=>{
    if(!doc.key||!doc.rows?.length||doc.rows.some(row=>!row.zh||!row.en))throw new Error('中英导读必须逐条保留中文和对应英文。');
    if(!/^https:\/\//.test(doc.origin))throw new Error('中英导读必须保留官方参考入口。');
    const pathKey=`bilingual/${doc.key}`;
    const pairs=doc.rows.map(row=>`## ${row.title}\n\n<div class="bilingual-pair"><div lang="zh-CN"><strong>中文导读</strong><p>${escape(row.zh)}</p></div><div lang="en"><strong>English study notes</strong><p>${escape(row.en)}</p></div></div>`).join('\n\n');
    const markdown=`# ${doc.title}\n\n${doc.intro}\n\n> 本页是本站编写的中英对照学习导读。英文栏对应中文导读；官方原文及课程内容请通过下方入口查阅。\n\n[${doc.sourceLabel}](${doc.origin}) · 参考信息核对日期：2026-11-29\n\n${pairs}\n\n## 带回题目练习\n\n${doc.practice}\n\n[返回主教材与准备方式](#/materials)\n`;
    return {id:stableId(pathKey),pathKey,title:doc.title,markdown,kind:'bilingual',source:'bilingual-guides',sourcePath:`站内导读/${doc.key}.md`,origin:doc.origin,category:'pm',track:'pm',topic:'中英对照',summary:doc.intro};
  });
}
