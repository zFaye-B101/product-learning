import fs from 'node:fs/promises';
const lock=JSON.parse(await fs.readFile('package-lock.json','utf8'));
const notices=['# Third-party software notices\n\nThese notices cover the website software. Learning material attribution and original licenses are available inside the encrypted reading library.\n'];
for(const [dir,record] of Object.entries(lock.packages)){
  if(!dir||record.dev)continue;
  const pkg=JSON.parse(await fs.readFile(`${dir}/package.json`,'utf8').catch(()=>'null'));if(!pkg)continue;
  const names=(await fs.readdir(dir)).filter(name=>/^(licen[cs]e|copying|ofl)([-.].*)?$/i.test(name));
  const texts=[];
  for(const name of names){try{texts.push(await fs.readFile(`${dir}/${name}`,'utf8'));}catch{}}
  notices.push(`\n## ${pkg.name} ${pkg.version}\nLicense: ${JSON.stringify(pkg.license || 'See upstream package')}\n${texts.join('\n')}`);
}
await fs.writeFile('public/THIRD_PARTY_LICENSES.txt',notices.join('\n').replace(/\r\n/g,'\n').replace(/[ \t]+$/gm,''));
console.log(`Collected ${notices.length-1} dependency notices.`);
